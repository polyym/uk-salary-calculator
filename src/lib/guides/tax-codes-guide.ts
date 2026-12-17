import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import type { PayExampleLine } from './worked-example.ts';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { calculateTwoJobs } from '#lib/calculators/two-jobs.ts';
import { TAX_CODE_UNIT_PENCE, TAX_TABLE_MONTHS } from '#lib/constants.ts';
import {
	allowanceGoneAtPence,
	flatRateCodes,
	freePayToDatePence,
	personalAllowanceAfterTaperPence,
	taxCodeFromAllowance
} from '#lib/payroll/tax-code.ts';
import { guideFigures, payExampleLines, typedTaxCode, worked } from './worked-example.ts';

interface SecondJobExample {
	readonly mainSalaryPence: number;
	/** The code the two jobs calculator gives the second job */
	readonly code: string;
	/** The income tax the second job's payslips take in the year */
	readonly yearTaxPence: number;
	/** The tax owed for the year on both jobs, less what both jobs' payslips take */
	readonly underpaidPence: number;
}

interface TaperRow {
	readonly incomePence: number;
	readonly allowancePence: number;
	readonly code: string;
}

/** Holds every figure the tax codes guide shows, in whole pence. */
export interface TaxCodesGuide {
	/** The code for the year's full personal allowance, such as 1257L */
	readonly standardCode: string;
	/** The same code as a Scottish taxpayer has it, such as S1257L */
	readonly scottishStandardCode: string;
	readonly personalAllowancePence: number;
	/** The pay that the standard code frees of tax each month, and each week */
	readonly monthlyFreePayPence: number;
	readonly weeklyFreePayPence: number;
	/** The pay that the standard code frees of tax over a year of monthly pay */
	readonly yearlyFreePayPence: number;
	/** A salary on the standard code, paid monthly */
	readonly standard: {
		readonly yearlySalaryPence: number;
		readonly lines: readonly PayExampleLine[];
		readonly yearTaxPence: number;
	};
	/** The codes that tax all pay at one rate, outside Scotland, lowest rate first */
	readonly flatRateCodes: readonly { readonly label: string; readonly rateBp: number }[];
	/** One salary's income tax for the year on the standard code, on BR and on 0T */
	readonly noAllowance: {
		readonly yearlySalaryPence: number;
		readonly standardYearTaxPence: number;
		readonly basicRateYearTaxPence: number;
		readonly zeroAllowanceYearTaxPence: number;
	};
	readonly kCode: {
		readonly code: string;
		readonly yearlySalaryPence: number;
		/** What a payroll adds to a year of monthly pay for the code's number */
		readonly addedPence: number;
		readonly yearTaxPence: number;
		/** The same salary's income tax for the year on the standard code */
		readonly standardYearTaxPence: number;
	};
	readonly emergency: {
		/** The emergency code for monthly pay, such as 1257L M1 */
		readonly code: string;
		/** The year's income tax on the emergency code for the standard example's steady salary */
		readonly steadyYearTaxPence: number;
		readonly yearlySalaryPence: number;
		readonly bonusPence: number;
		/** The year's income tax with the bonus on the standard code, then on the emergency code */
		readonly cumulativeYearTaxPence: number;
		readonly yearTaxPence: number;
		/** What the emergency code's payslips take above the standard code's */
		readonly extraPence: number;
	};
	readonly secondJob: {
		readonly secondSalaryPence: number;
		/** A main job in the basic rate band, one in the higher rate band, and one near its top */
		readonly basicRate: SecondJobExample;
		readonly higherRate: SecondJobExample;
		readonly nearHigherRate: SecondJobExample;
	};
	readonly taper: {
		/** The income above which the allowance falls, and the income at which none is left */
		readonly thresholdPence: number;
		readonly goneAtPence: number;
		/** The allowance and the code at four incomes, from the threshold to where none is left */
		readonly rows: readonly TaperRow[];
	};
}

// The examples' salaries divide by 12, so that twelve equal payslips add up to the salary
const STANDARD_SALARY_PENCE = 3_000_000;
const NO_ALLOWANCE_SALARY_PENCE = 6_000_000;

// GOV.UK's own example of a K code, in "Understanding your employees' tax codes: what the
// letters mean": code K475 on a salary of £27,000
const K_CODE_NUMBER = 475;
const K_CODE_SALARY_PENCE = 2_700_000;

// A bonus in the sixth month, so that six months of the year are left for a cumulative code to
// even the tax out
const BONUS_SALARY_PENCE = 4_200_000;
const BONUS_PENCE = 1_000_000;
const BONUS_PAYDAY_NUMBER = 6;

// A second job beside a main job in the basic rate band, one in the higher rate band, and one
// close enough to the higher rate that part of the second job's pay falls in it
const SECOND_JOB_SALARY_PENCE = 600_000;
const MAIN_JOB_SALARIES_PENCE = {
	basicRate: 3_000_000,
	higherRate: 6_000_000,
	nearHigherRate: 4_800_000
};

// Incomes between the income limit for the allowance and the income that leaves none
const TAPER_INCOMES_PENCE = [10_800_000, 12_000_000];

/**
 * Works out every figure in the tax codes guide for a tax year: the codes and rates from the
 * year's data, and each example through the take-home and two jobs calculators, on monthly pay
 * outside Scotland, with no pension and no student loan.
 * @returns The figures, or the message of the first example that a calculator could not work out
 */
export function taxCodesGuide(taxYear: TaxYear): Result<TaxCodesGuide> {
	return guideFigures(() => {
		const { personalAllowancePence, taperThresholdPence } = taxYear;
		const standardCode = taxCodeFromAllowance(personalAllowancePence, taxYear, false);
		// A code number stands for ten times as many pounds of allowance
		const codeNumber = personalAllowancePence / TAX_CODE_UNIT_PENCE;
		const emergencyCode = `${standardCode.label} M1`;
		const yearOfMonthsPence = (codeUnits: number) =>
			freePayToDatePence({
				codeNumber: codeUnits,
				payFrequency: 'monthly',
				tableNumber: TAX_TABLE_MONTHS
			});
		const takeHomeFor = (yearlySalaryPence: number, code?: string) =>
			worked(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear,
					taxCode: code === undefined ? undefined : typedTaxCode(code, taxYear, false)
				})
			);

		const standard = takeHomeFor(STANDARD_SALARY_PENCE);
		const kCode = `K${String(K_CODE_NUMBER)}`;
		const bonus = {
			amountPence: BONUS_PENCE,
			paydayNumber: BONUS_PAYDAY_NUMBER,
			isPensionable: false
		};
		const bonusOnEmergencyCode = worked(
			calculateTakeHome({
				yearlySalaryPence: BONUS_SALARY_PENCE,
				payFrequency: 'monthly',
				taxYear,
				bonus,
				taxCode: typedTaxCode(emergencyCode, taxYear, false)
			})
		);
		const secondJobFor = (mainSalaryPence: number): SecondJobExample => {
			const { jobs, summary } = worked(
				calculateTwoJobs({
					taxYear,
					jobs: [
						{ yearlySalaryPence: mainSalaryPence, payFrequency: 'monthly' },
						{ yearlySalaryPence: SECOND_JOB_SALARY_PENCE, payFrequency: 'monthly' }
					]
				})
			);
			return {
				mainSalaryPence,
				code: jobs[1].taxCode.label,
				yearTaxPence: jobs[1].year.incomeTaxPence,
				underpaidPence: summary.taxDifferencePence
			};
		};
		const goneAtPence = allowanceGoneAtPence(taxYear);
		const bonusOnStandardCode = worked(
			calculateTakeHome({
				yearlySalaryPence: BONUS_SALARY_PENCE,
				payFrequency: 'monthly',
				taxYear,
				bonus
			})
		);

		return {
			standardCode: standardCode.label,
			scottishStandardCode: taxCodeFromAllowance(personalAllowancePence, taxYear, true).label,
			personalAllowancePence,
			monthlyFreePayPence: freePayToDatePence({
				codeNumber,
				payFrequency: 'monthly',
				tableNumber: 1
			}),
			weeklyFreePayPence: freePayToDatePence({
				codeNumber,
				payFrequency: 'weekly',
				tableNumber: 1
			}),
			yearlyFreePayPence: yearOfMonthsPence(codeNumber),
			standard: {
				yearlySalaryPence: STANDARD_SALARY_PENCE,
				lines: payExampleLines(standard),
				yearTaxPence: standard.year.incomeTaxPence
			},
			flatRateCodes: flatRateCodes(taxYear, false),
			noAllowance: {
				yearlySalaryPence: NO_ALLOWANCE_SALARY_PENCE,
				standardYearTaxPence: takeHomeFor(NO_ALLOWANCE_SALARY_PENCE).year.incomeTaxPence,
				basicRateYearTaxPence: takeHomeFor(NO_ALLOWANCE_SALARY_PENCE, 'BR').year.incomeTaxPence,
				zeroAllowanceYearTaxPence: takeHomeFor(NO_ALLOWANCE_SALARY_PENCE, '0T').year.incomeTaxPence
			},
			kCode: {
				code: kCode,
				yearlySalaryPence: K_CODE_SALARY_PENCE,
				addedPence: yearOfMonthsPence(K_CODE_NUMBER),
				yearTaxPence: takeHomeFor(K_CODE_SALARY_PENCE, kCode).year.incomeTaxPence,
				standardYearTaxPence: takeHomeFor(K_CODE_SALARY_PENCE).year.incomeTaxPence
			},
			emergency: {
				code: emergencyCode,
				steadyYearTaxPence: takeHomeFor(STANDARD_SALARY_PENCE, emergencyCode).year.incomeTaxPence,
				yearlySalaryPence: BONUS_SALARY_PENCE,
				bonusPence: BONUS_PENCE,
				cumulativeYearTaxPence: bonusOnStandardCode.year.incomeTaxPence,
				yearTaxPence: bonusOnEmergencyCode.year.incomeTaxPence,
				extraPence:
					bonusOnEmergencyCode.year.incomeTaxPence - bonusOnStandardCode.year.incomeTaxPence
			},
			secondJob: {
				secondSalaryPence: SECOND_JOB_SALARY_PENCE,
				basicRate: secondJobFor(MAIN_JOB_SALARIES_PENCE.basicRate),
				higherRate: secondJobFor(MAIN_JOB_SALARIES_PENCE.higherRate),
				nearHigherRate: secondJobFor(MAIN_JOB_SALARIES_PENCE.nearHigherRate)
			},
			taper: {
				thresholdPence: taperThresholdPence,
				goneAtPence,
				rows: [taperThresholdPence, ...TAPER_INCOMES_PENCE, goneAtPence].map((incomePence) => {
					const allowancePence = personalAllowanceAfterTaperPence(incomePence, taxYear);
					return {
						incomePence,
						allowancePence,
						code: taxCodeFromAllowance(allowancePence, taxYear, false).label
					};
				})
			}
		};
	});
}
