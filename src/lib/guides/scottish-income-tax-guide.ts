import type { IncomeTaxSalaryRow } from '#lib/income-tax-rates.ts';
import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { PENCE_PER_POUND } from '#lib/constants.ts';
import { incomeTaxSalaryRows } from '#lib/income-tax-rates.ts';
import { taxOwedForYear } from '#lib/payroll/income-tax.ts';
import { reliefAtSourceSharesBp } from '#lib/payroll/pension.ts';
import {
	allowanceGoneAtPence,
	basicRateBandIndex,
	taxCodeFromAllowance
} from '#lib/payroll/tax-code.ts';
import { guideFigures, typedTaxCode, worked } from './worked-example.ts';

interface BreakEven {
	/** The highest salary, in whole pounds, at which a Scottish taxpayer owes no more tax */
	readonly salaryPence: number;
	/** The most a Scottish taxpayer owes less than someone elsewhere, at any salary */
	readonly largestSavingPence: number;
}

/** Holds every figure the Scottish income tax guide shows, in whole pence. */
export interface ScottishIncomeTaxGuide {
	readonly personalAllowancePence: number;
	/** The income above which the allowance falls, and the income at which none is left */
	readonly taperThresholdPence: number;
	readonly allowanceGoneAtPence: number;
	/** Each nation's rates by salary, lowest first */
	readonly scottishRows: readonly IncomeTaxSalaryRow[];
	readonly restOfUkRows: readonly IncomeTaxSalaryRow[];
	/** Where the two nations' tax is equal; left out in a year with no such salary */
	readonly breakEven?: BreakEven;
	/** The Scottish higher rate, and the salary above which each nation's higher rate starts */
	readonly higherRateBp: number;
	readonly higherRateAbovePence: number;
	readonly restOfUkHigherRateAbovePence: number;
	/** Take-home pay for the year in Scotland at a few salaries, lowest first */
	readonly comparison: readonly {
		readonly yearlySalaryPence: number;
		readonly scottishTakeHomePence: number;
		/** Scotland's take-home pay less that of the rest of the UK, which is negative when lower */
		readonly differencePence: number;
	}[];
	/** The employee's main rate of National Insurance and the yearly pay it stops at */
	readonly nationalInsuranceRateBp: number;
	readonly upperEarningsLimitPence: number;
	/** A pay rise where the Scottish higher rate meets the main rate of National Insurance */
	readonly rise: {
		readonly fromSalaryPence: number;
		readonly toSalaryPence: number;
		/** What the rise adds to the year's take-home pay in each nation */
		readonly scottishKeptPence: number;
		readonly restOfUkKeptPence: number;
	};
	/** A Scottish taxpayer's standard code, such as S1257L */
	readonly standardCode: string;
	readonly emergency: {
		/** The standard emergency code for monthly pay, which has no S */
		readonly code: string;
		readonly yearlySalaryPence: number;
		/** The year's income tax its payslips take, at the rates of the rest of the UK */
		readonly yearTaxPence: number;
		/** The tax owed for the year at Scottish rates, less what those payslips take */
		readonly underpaidPence: number;
	};
	readonly pension: {
		/** The share of a relief at source contribution that HMRC adds */
		readonly hmrcBp: number;
		readonly starterRateBp: number;
		/** The further relief to claim at each rate above the basic rate, lowest first */
		readonly claims: readonly { readonly name: string; readonly rateBp: number }[];
	};
}

const HIGHER_RATE_NAME = 'Higher rate';

// The salaries divide by 12, so that twelve equal payslips add up to the salary. Two are in the
// Scottish basic rate band, one in the intermediate band and two in the higher rate band
const COMPARISON_SALARIES_PENCE = [2_400_000, 3_000_000, 3_600_000, 4_800_000, 6_000_000];

// A rise of £100 a month between salaries that both pay the Scottish higher rate and the main
// rate of National Insurance
const RISE_FROM_SALARY_PENCE = 4_560_000;
const RISE_TO_SALARY_PENCE = 4_680_000;

const EMERGENCY_SALARY_PENCE = 4_200_000;

/**
 * Works out every figure in the Scottish income tax guide for a tax year: the rates and bands
 * from the year's data, and each example through the take-home calculator, on monthly pay with
 * the tax code the calculator builds, no pension and no student loan.
 * @returns The figures, or the message of the first example that a calculator could not work out
 */
export function scottishIncomeTaxGuide(taxYear: TaxYear): Result<ScottishIncomeTaxGuide> {
	return guideFigures(() => {
		const { personalAllowancePence, taperThresholdPence } = taxYear;
		const scottishRows = incomeTaxSalaryRows(taxYear, true);
		const restOfUkRows = incomeTaxSalaryRows(taxYear, false);
		const yearTakeHomePence = (yearlySalaryPence: number, isScottish: boolean) =>
			worked(calculateTakeHome({ yearlySalaryPence, payFrequency: 'monthly', taxYear, isScottish }))
				.year.takeHomePence;
		const higherRate = higherRateRow(scottishRows);
		const emergencyCode = `${taxCodeFromAllowance(personalAllowancePence, taxYear, false).label} M1`;
		const onEmergencyCode = worked(
			calculateTakeHome({
				yearlySalaryPence: EMERGENCY_SALARY_PENCE,
				payFrequency: 'monthly',
				taxYear,
				isScottish: true,
				taxCode: typedTaxCode(emergencyCode, taxYear, true)
			})
		);
		const basicRateIndex = basicRateBandIndex(true);
		const basicRateBp = scottishRows[basicRateIndex].rateBp;

		return {
			personalAllowancePence,
			taperThresholdPence,
			allowanceGoneAtPence: allowanceGoneAtPence(taxYear),
			scottishRows,
			restOfUkRows,
			breakEven: scottishBreakEven(taxYear),
			higherRateBp: higherRate.rateBp,
			higherRateAbovePence: higherRate.abovePence,
			restOfUkHigherRateAbovePence: higherRateRow(restOfUkRows).abovePence,
			comparison: COMPARISON_SALARIES_PENCE.map((yearlySalaryPence) => {
				const scottishTakeHomePence = yearTakeHomePence(yearlySalaryPence, true);
				return {
					yearlySalaryPence,
					scottishTakeHomePence,
					differencePence: scottishTakeHomePence - yearTakeHomePence(yearlySalaryPence, false)
				};
			}),
			nationalInsuranceRateBp: taxYear.nationalInsuranceMainRateBp,
			upperEarningsLimitPence: taxYear.yearlyUpperEarningsLimitPence,
			rise: {
				fromSalaryPence: RISE_FROM_SALARY_PENCE,
				toSalaryPence: RISE_TO_SALARY_PENCE,
				scottishKeptPence:
					yearTakeHomePence(RISE_TO_SALARY_PENCE, true) -
					yearTakeHomePence(RISE_FROM_SALARY_PENCE, true),
				restOfUkKeptPence:
					yearTakeHomePence(RISE_TO_SALARY_PENCE, false) -
					yearTakeHomePence(RISE_FROM_SALARY_PENCE, false)
			},
			standardCode: taxCodeFromAllowance(personalAllowancePence, taxYear, true).label,
			emergency: {
				code: emergencyCode,
				yearlySalaryPence: EMERGENCY_SALARY_PENCE,
				yearTaxPence: onEmergencyCode.year.incomeTaxPence,
				underpaidPence: onEmergencyCode.taxDifferencePence
			},
			pension: {
				hmrcBp: reliefAtSourceSharesBp(taxYear).hmrcBp,
				starterRateBp: scottishRows[0].rateBp,
				claims: scottishRows
					.slice(basicRateIndex + 1)
					.map(({ name, rateBp }) => ({ name, rateBp: rateBp - basicRateBp }))
			}
		};
	});
}

/**
 * Finds where a Scottish taxpayer and someone elsewhere in the UK owe the same income tax on a
 * salary. The Scottish starter rate is below the basic rate, so a Scottish taxpayer owes less at
 * first, and the rates above the basic rate then take the saving back. The gap between the two
 * changes at one steady rate between the tops of the bands and the allowance's income limit, so
 * it is read at each of them, and the salary is found on the line between the two where the gap
 * passes nothing.
 * @returns Undefined when a Scottish taxpayer owes less at no salary, or never owes more
 */
export function scottishBreakEven(
	taxYear: Pick<
		TaxYear,
		'personalAllowancePence' | 'taperThresholdPence' | 'restOfUkBands' | 'scottishBands'
	>
): BreakEven | undefined {
	const extraTaxPence = (salaryPence: number): number => {
		const income = { netIncomePence: salaryPence, adjustedNetIncomePence: salaryPence };
		return (
			taxOwedForYear(income, taxYear, true).taxPence -
			taxOwedForYear(income, taxYear, false).taxPence
		);
	};
	const bandTopsPence = [true, false]
		.flatMap((isScottish) => incomeTaxSalaryRows(taxYear, isScottish))
		.flatMap(({ upToPence }) => upToPence ?? []);
	const turnsPence = [...bandTopsPence, taxYear.taperThresholdPence].toSorted(
		(first, second) => first - second
	);
	let lowerPence = taxYear.personalAllowancePence;
	let largestSavingPence = 0;
	for (const upperPence of turnsPence) {
		const lowerExtraPence = extraTaxPence(lowerPence);
		const upperExtraPence = extraTaxPence(upperPence);
		largestSavingPence = Math.max(largestSavingPence, -lowerExtraPence);
		if (largestSavingPence > 0 && upperExtraPence > 0) {
			const salaryPence =
				lowerPence +
				(-lowerExtraPence * (upperPence - lowerPence)) / (upperExtraPence - lowerExtraPence);
			return {
				salaryPence: Math.floor(salaryPence / PENCE_PER_POUND) * PENCE_PER_POUND,
				largestSavingPence
			};
		}
		lowerPence = upperPence;
	}
	return undefined;
}

function higherRateRow(rows: readonly IncomeTaxSalaryRow[]): IncomeTaxSalaryRow {
	const row = rows.find(({ name }) => name === HIGHER_RATE_NAME);
	if (row === undefined) {
		throw new Error('The year has no higher rate of income tax.');
	}
	return row;
}
