import type { OvertimeChoice } from '#lib/payroll/overtime.ts';
import type { PayrollInput } from '#lib/payroll/payroll.ts';
import type { Result } from '#lib/result.ts';
import { HUNDREDTHS_PER_WHOLE, WEEKS_PER_YEAR } from '#lib/constants.ts';
import { hourlyRateFromTypedRate } from '#lib/payroll/overtime.ts';
import { calculateTakeHome, type TakeHome } from './results.ts';

/**
 * Holds what the hourly page needs: the take-home page's input, with an hourly rate in place of
 * the salary, and the overtime as the overtime fields give it, with no hourly rate of its own.
 */
export interface HourlyInput extends Omit<PayrollInput, 'yearlySalaryPence' | 'overtime'> {
	/** More than 0 */
	readonly hourlyRatePence: number;
	/** More than 0 and up to 16,800 */
	readonly hoursPerWeekHundredths: number;
	readonly overtime?: OvertimeChoice;
}

/** Holds the hourly page's results. */
interface HourlyPay {
	/** The hourly rate × the hours a week, to the nearest penny */
	readonly weeklyPayPence: number;
	/** 52 weeks of the weekly pay, which the payroll year runs on as the salary */
	readonly yearlySalaryPence: number;
	readonly takeHome: TakeHome;
}

/**
 * Works out take-home pay from an hourly rate. Weekly pay is the rate × the hours a week, to
 * the nearest penny, since an employer pays someone paid by the hour for the hours in each pay
 * period (GOV.UK's "Minimum wage for different types of work: paid by the hour"). The yearly
 * salary is 52 weeks of it, exactly, the weeks regulation 22(2) of the National Minimum Wage
 * Regulations 2015 shares a year's hours over. The hours are taken to be the same every week,
 * so the salary is paid in equal parts, as regulation 21(5) expects of salaried hours work,
 * and the take-home results are worked on it with the options, as `calculateTakeHome` works
 * them for a salary. Overtime by hours is paid on the typed rate, as `hourlyRateFromTypedRate`
 * gives it, since that is the contract's own rate; GOV.UK's "Overtime: your rights", under
 * "Overtime pay", leaves the rate to the contract, so the choice is the app's own.
 * @returns The results, or the take-home results' message, the one for pay over
 *   `MAX_GROSS_PENCE` among them, so that the cap has one home
 */
export function calculateHourlyPay(input: HourlyInput): Result<HourlyPay> {
	const { hourlyRatePence, hoursPerWeekHundredths, overtime, ...options } = input;
	const weeklyPayPence = payForHoursPence(hourlyRatePence, hoursPerWeekHundredths);
	const yearlySalaryPence = weeklyPayPence * WEEKS_PER_YEAR;
	const takeHome = calculateTakeHome({
		...options,
		yearlySalaryPence,
		overtime:
			overtime?.kind === 'hours'
				? { ...overtime, hourlyRate: hourlyRateFromTypedRate(hourlyRatePence) }
				: overtime
	});
	if (!takeHome.success) {
		return takeHome;
	}
	return { success: true, data: { weeklyPayPence, yearlySalaryPence, takeHome: takeHome.data } };
}

/**
 * Works out the pay for some hours at an hourly rate: the rate in pence × the hours in
 * hundredths ÷ 100, to the nearest penny, an exact half penny going up, so £12.71 for 37.5
 * hours is £476.625 and gives £476.63. No HMRC rule rounds the product, so the rounding is the
 * app's own. Within the form's limits the product stays below 2 × 10^13, so it is exact.
 */
function payForHoursPence(hourlyRatePence: number, hoursHundredths: number): number {
	return Math.round((hourlyRatePence * hoursHundredths) / HUNDREDTHS_PER_WHOLE);
}
