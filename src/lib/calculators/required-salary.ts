import type { PayrollInput, Payslip } from '#lib/payroll/payroll.ts';
import type { TaxCode } from '#lib/payroll/tax-code.ts';
import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import {
	CODE_STEP_FALL_PENCE,
	FULL_RATE_BP,
	GAIN_UNITS_PER_WHOLE,
	LOAN_ROUNDING_FALL_PENCE,
	MAX_GROSS_PENCE,
	MAX_REQUIRED_SALARY_SCAN_POUNDS,
	MONTHS_PER_YEAR,
	OVERRIDING_LIMIT_BP,
	PAYDAY_ROUNDING_FALL_PENCE,
	PAYDAYS_PER_YEAR,
	PENCE_PER_POUND
} from '#lib/constants.ts';
import {
	REQUIRED_SALARY_PENSION_MESSAGE,
	REQUIRED_SALARY_SCAN_MESSAGE,
	requiredSalaryNoAnswerMessage
} from '#lib/errors.ts';
import { formatWholePounds } from '#lib/money.ts';
import { runPayrollYear } from '#lib/payroll/payroll.ts';
import { reliefAtSourceSharesBp } from '#lib/payroll/pension.ts';
import { studentLoanFigures } from '#lib/payroll/student-loans.ts';
import { checkTaxCodeForYear, isOnScottishBands } from '#lib/payroll/tax-code.ts';
import { incomeTaxBands } from '#lib/tax-years.ts';
import { calculateTakeHome, type TakeHome } from './results.ts';

export interface RequiredSalaryInput extends Pick<
	PayrollInput,
	'payFrequency' | 'taxYear' | 'taxCode' | 'studentLoans' | 'pension' | 'isScottish'
> {
	/** The take-home pay wanted, more than 0 */
	readonly monthlyTargetPence: number;
}

interface PaydayBelowTarget extends Payslip {
	readonly shortfallPence: number;
}

interface RequiredSalary {
	/** The lowest whole-pound yearly salary whose year of take-home pay meets the target */
	readonly yearlySalaryPence: number;
	/** 12 × the monthly target */
	readonly yearlyTargetPence: number;
	readonly takeHome: TakeHome;
	/**
	 * On monthly pay, the payslips whose take-home pay is below the monthly target, in order; none
	 * on other pay frequencies, whose payslips are not a month's pay
	 */
	readonly paydaysBelowTarget: readonly PaydayBelowTarget[];
}

/** Holds the rates that apply side by side over one stretch of salary. */
interface GainBand {
	/** The rate of income tax, or the overriding limit where it holds tax to half the pay */
	readonly taxRateBp: number;
	/** The tax that the taper adds for each £1 of adjusted net income, and 0 outside it */
	readonly taperRateBp: number;
	/** True above the upper earnings limit, where NI takes its additional rate rather than its main one */
	readonly isAboveUpperEarningsLimit: boolean;
}

/**
 * Finds the lowest whole-pound yearly salary, from £0 up to `MAX_GROSS_PENCE`, whose year of
 * take-home pay, the sum of its payslips, is at least 12 × the monthly target. Each salary tried
 * runs a whole payroll year with no payday date, so with no extra payday; a typed code stays the
 * same at every salary, and a blank one is built from each salary's own year (Income Tax Act
 * 2007, section 35). Take-home pay does not rise with every pound: taxable pay to date is cut to
 * whole pounds (paragraph 4.4.4 of HMRC's Specification for PAYE Tax Table Routines v24.0), each
 * loan is cut to whole pounds on each payday (section 3 of HMRC's "Collection of student loans
 * from 6 April 2026"), NI is rounded to the penny on each payday, and a built code moves in steps
 * of £10 of allowance (paragraph 4.3.1b). So a bisection over whole pounds finds a salary that
 * meets the target, and a scan then tries every pound below it, as far down as the largest fall
 * those roundings can cause ÷ the smallest gain each £1 of salary brings, and the lowest salary
 * there that meets the target is the answer. A salary whose pay cannot take a fixed pension
 * misses the target. No source covers such a search, so the search and its bounds are the app's
 * own.
 * @returns A message in place of the results: before any salary is tried, for a typed D code the
 *   year's bands do not hold, for a pension under which take-home pay falls somewhere as the
 *   salary rises, or for one under which it rises so slowly that the scan would pass
 *   `MAX_REQUIRED_SALARY_SCAN_POUNDS`; after the search, when no salary up to `MAX_GROSS_PENCE`
 *   meets the target
 */
export function findRequiredSalary(input: RequiredSalaryInput): Result<RequiredSalary> {
	const { monthlyTargetPence, ...options } = input;
	const { payFrequency, taxYear, taxCode } = options;
	// Before the bounds, which read a flat-rate code's band from the year
	if (taxCode !== undefined) {
		const checkedTaxCode = checkTaxCodeForYear(taxCode, taxYear, options.isScottish === true);
		if (!checkedTaxCode.success) {
			return checkedTaxCode;
		}
	}
	const scanPounds = scanWidthPounds(options);
	if (scanPounds === undefined) {
		return { success: false, error: REQUIRED_SALARY_PENSION_MESSAGE };
	}
	if (scanPounds > MAX_REQUIRED_SALARY_SCAN_POUNDS) {
		return { success: false, error: REQUIRED_SALARY_SCAN_MESSAGE };
	}
	const yearlyTargetPence = monthlyTargetPence * MONTHS_PER_YEAR;
	function meetsTarget(salaryPounds: number): boolean {
		const payroll = runPayrollYear({
			...options,
			yearlySalaryPence: salaryPounds * PENCE_PER_POUND
		});
		// A salary too low to pay a fixed pension is refused, and take-home pay reaches the target
		// only at a salary that pays it, so the lowest salary found still pays it
		return payroll.success && payroll.data.year.takeHomePence >= yearlyTargetPence;
	}
	const capPounds = MAX_GROSS_PENCE / PENCE_PER_POUND;
	// One pound past the cap stands for no salary that meets the target
	let bisectedPounds = capPounds + 1;
	if (meetsTarget(capPounds)) {
		// £0 pays nothing, so it misses a target above £0, and the bisection keeps a salary that
		// misses below one that meets
		let lowPounds = 0;
		bisectedPounds = capPounds;
		while (bisectedPounds - lowPounds > 1) {
			const middlePounds = Math.floor((lowPounds + bisectedPounds) / 2);
			if (meetsTarget(middlePounds)) {
				bisectedPounds = middlePounds;
			} else {
				lowPounds = middlePounds;
			}
		}
	}
	let answerPounds = bisectedPounds;
	const lowestScannedPounds = Math.max(0, bisectedPounds - scanPounds);
	for (let salaryPounds = bisectedPounds - 1; salaryPounds >= lowestScannedPounds; salaryPounds--) {
		if (meetsTarget(salaryPounds)) {
			answerPounds = salaryPounds;
		}
	}
	if (answerPounds > capPounds) {
		return {
			success: false,
			error: requiredSalaryNoAnswerMessage(formatWholePounds(MAX_GROSS_PENCE))
		};
	}
	const answerInput = { ...options, yearlySalaryPence: answerPounds * PENCE_PER_POUND };
	const takeHome = calculateTakeHome(answerInput);
	if (!takeHome.success) {
		return takeHome;
	}
	return {
		success: true,
		data: {
			yearlySalaryPence: answerInput.yearlySalaryPence,
			yearlyTargetPence,
			takeHome: takeHome.data,
			paydaysBelowTarget:
				payFrequency === 'monthly'
					? takeHome.data.yearPayslips
							.filter(({ takeHomePence }) => takeHomePence < monthlyTargetPence)
							.map((payslip) => ({
								...payslip,
								shortfallPence: monthlyTargetPence - payslip.takeHomePence
							}))
					: []
		}
	};
}

/**
 * Works out how many whole pounds the scan tries below the salary the bisection finds: the
 * largest fall in a year's take-home pay that the roundings can cause, ÷ the smallest gain in
 * take-home pay that each £1 of salary brings, rounded up to the pound. Over any rise in salary,
 * take-home pay rises by at least the gain times the rise, less the largest fall, so a salary
 * that far below one that misses the target misses it too. The smallest gain is the least, over
 * the bands of salary that `gainBands` lists, of
 * (1 − s)(1 − m − L) − n − t(1 − s − n) − k(1 − s − n − r) − (1 − b)r, with t the tax rate, m
 * the NI rate and k the taper's rate in the band, L the rates of the loans that run, b the basic
 * rate, which HMRC adds under relief at source (Finance Act 2004, section 192), and s, n and r
 * the pension percentage under salary sacrifice, net pay or relief at source. A fixed pension
 * takes the same at every salary, so it counts as 0. So does a percentage of qualifying earnings
 * in a band above the upper earnings limit, as long as the upper limit of qualifying earnings is
 * no higher, since those earnings stop there (Pensions Act 2008, section 13(1)). Under relief at
 * source either still lowers adjusted net income, so it still moves the taper into the top band.
 * The largest fall is £1 on each payday for the tax and NI roundings, £1 on each payday for each
 * loan that runs, and £10 for one step of a built code. Both bounds are the app's own. The gain
 * is held exactly in hundred-millionths of a pound for each £1, since rounding it first could
 * make the scan £1 too narrow.
 * @returns Whole pounds; or undefined when the smallest gain is 0 or less, as then take-home pay
 *   falls somewhere as the salary rises
 */
function scanWidthPounds({
	payFrequency,
	taxYear,
	taxCode,
	studentLoans,
	pension,
	isScottish
}: Omit<RequiredSalaryInput, 'monthlyTargetPence'>): number | undefined {
	const runningLoans = [
		studentLoans === undefined ? undefined : studentLoanFigures(studentLoans.plans, taxYear),
		studentLoans?.hasPostgraduateLoan === true ? taxYear.postgraduateLoan : undefined
	].filter((loan) => loan !== undefined);
	const loanRateTotalBp = runningLoans.reduce((total, { rateBp }) => total + rateBp, 0);
	const percentage = pension?.contribution.kind === 'percentage' ? pension.contribution : undefined;
	const isFixedAboveUpperEarningsLimit =
		percentage?.base === 'qualifying-earnings' &&
		taxYear.pensionThresholds[payFrequency].qualifyingEarningsUpperLimitPence <=
			taxYear.nationalInsuranceThresholds[payFrequency].upperEarningsLimitPence;
	const workerShareBp = reliefAtSourceSharesBp(taxYear).workerBp;
	const gainUnits = Math.min(
		...gainBands(taxCode, taxYear, isScottish === true, pension?.relief === 'relief-at-source').map(
			({ taxRateBp, taperRateBp, isAboveUpperEarningsLimit }) => {
				const nationalInsuranceRateBp = isAboveUpperEarningsLimit
					? taxYear.nationalInsuranceAdditionalRateBp
					: taxYear.nationalInsuranceMainRateBp;
				const pensionRateBp =
					percentage === undefined || (isAboveUpperEarningsLimit && isFixedAboveUpperEarningsLimit)
						? 0
						: percentage.rateBp;
				const sacrificeBp = pension?.relief === 'salary-sacrifice' ? pensionRateBp : 0;
				const netPayBp = pension?.relief === 'net-pay' ? pensionRateBp : 0;
				const reliefAtSourceBp = pension?.relief === 'relief-at-source' ? pensionRateBp : 0;
				return (
					(FULL_RATE_BP - sacrificeBp) *
						(FULL_RATE_BP - nationalInsuranceRateBp - loanRateTotalBp) -
					netPayBp * FULL_RATE_BP -
					taxRateBp * (FULL_RATE_BP - sacrificeBp - netPayBp) -
					taperRateBp * (FULL_RATE_BP - sacrificeBp - netPayBp - reliefAtSourceBp) -
					workerShareBp * reliefAtSourceBp
				);
			}
		)
	);
	if (gainUnits <= 0) {
		return undefined;
	}
	const largestFallPence =
		PAYDAYS_PER_YEAR[payFrequency] *
			(PAYDAY_ROUNDING_FALL_PENCE + runningLoans.length * LOAN_ROUNDING_FALL_PENCE) +
		CODE_STEP_FALL_PENCE;
	// Every product stays below 2^53, and the quotient's part of a pound, at least 1 ÷ the gain,
	// is far larger than the error in dividing, so rounding up gives the exact whole pounds
	return Math.ceil((largestFallPence * GAIN_UNITS_PER_WHOLE) / (PENCE_PER_POUND * gainUnits));
}

/**
 * Lists the bands of salary where a tax code's take-home pay rises least, each with the rates
 * that meet there, on the income tax bands the payslips use: a typed code's own, as
 * `isOnScottishBands` tells them, and the nation's for a built code. Beside the main NI rate a
 * built code meets the rate on pay at the upper earnings limit: the basic rate outside Scotland,
 * where the higher rate starts at that limit, and the Scottish higher rate, which starts below
 * it. It meets the taper at the rate on pay where the allowance runs out, the highest rate the
 * taper reaches, and the top band beside the additional NI rate, and under relief at source the
 * taper in the top band too: the contribution, a fixed amount as much as a percentage, lowers
 * adjusted net income, which the taper follows (Income Tax Act 2007, section 58), while payroll
 * taxes the whole pay. A typed code with free pay, whose taxable pay is never more than its pay,
 * meets beside the main NI rate the rate on taxable pay at the upper earnings limit, and the top
 * rate beside the additional one. Beside the main NI rate, a K code meets half the pay, where
 * the overriding limit holds tax (Appendix A of HMRC's Specification for PAYE Tax Table Routines
 * v24.0, Maxrate); BR and a D code meet their band's rate; and NT meets no tax. A band that no
 * real pay reaches only widens the scan.
 * @param taxCode - A typed code, already checked against the year's bands; left out when the
 *   code is built from each salary
 */
function gainBands(
	taxCode: TaxCode | undefined,
	taxYear: TaxYear,
	isScottish: boolean,
	hasReliefAtSource: boolean
): readonly GainBand[] {
	const bands = incomeTaxBands(
		taxYear,
		taxCode === undefined ? isScottish : isOnScottishBands(taxCode)
	);
	// A band's top is in the band, and the last band has no top
	const rateAtBp = (yearlyTaxablePayPence: number): number =>
		bands[
			bands.findIndex(
				({ upToPence }) => upToPence === undefined || upToPence >= yearlyTaxablePayPence
			)
		].rateBp;
	const topBand: GainBand = {
		taxRateBp: Math.max(...bands.map(({ rateBp }) => rateBp)),
		taperRateBp: 0,
		isAboveUpperEarningsLimit: true
	};
	const atMainRate = (taxRateBp: number): GainBand[] => [
		{ taxRateBp, taperRateBp: 0, isAboveUpperEarningsLimit: false }
	];
	switch (taxCode?.kind) {
		case undefined: {
			// The allowance runs out at the income limit plus twice the allowance, where all the pay is
			// taxable (Income Tax Act 2007, section 35)
			const taperBandRateBp = rateAtBp(
				taxYear.taperThresholdPence + 2 * taxYear.personalAllowancePence
			);
			return [
				...atMainRate(
					rateAtBp(taxYear.yearlyUpperEarningsLimitPence - taxYear.personalAllowancePence)
				),
				{
					taxRateBp: taperBandRateBp,
					taperRateBp: taperRateBp(taperBandRateBp),
					isAboveUpperEarningsLimit: true
				},
				{
					...topBand,
					taperRateBp: hasReliefAtSource ? taperRateBp(topBand.taxRateBp) : 0
				}
			];
		}
		case 'suffix': {
			return [...atMainRate(rateAtBp(taxYear.yearlyUpperEarningsLimitPence)), topBand];
		}
		case 'k': {
			return atMainRate(OVERRIDING_LIMIT_BP);
		}
		case 'flat-rate': {
			return atMainRate(bands[taxCode.bandIndex].rateBp);
		}
		case 'no-tax': {
			return atMainRate(0);
		}
		default: {
			// Never reached: switch-exhaustiveness-check makes every kind of code, and no code, a
			// case above
			return taxCode;
		}
	}
}

/**
 * Works out the tax that the taper adds for each £1 of adjusted net income in a band, in basis
 * points: the taper takes £1 of allowance for each £2 above the income limit (Income Tax Act 2007,
 * section 35(2)), and the band's rate taxes that £1. Half an odd rate is rounded up to a whole
 * basis point, which can only lower the gain, so the scan can only widen. The app's own rounding.
 */
function taperRateBp(taxRateBp: number): number {
	return Math.ceil(taxRateBp / 2);
}
