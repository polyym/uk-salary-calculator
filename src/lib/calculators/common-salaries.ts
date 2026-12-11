import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { COMMON_SALARIES_PENCE } from '#lib/constants.ts';
import { calculateTakeHome } from './results.ts';

interface TakeHomeFigures {
	/** The payslip most months show */
	readonly monthlyPence: number;
	readonly yearlyPence: number;
}

interface CommonSalaryRow {
	readonly yearlySalaryPence: number;
	readonly restOfUk: TakeHomeFigures;
	readonly scottish: TakeHomeFigures;
}

/**
 * Works out take-home pay at each of `COMMON_SALARIES_PENCE` in a tax year, outside Scotland and
 * in Scotland, as the take-home calculator does for monthly pay with every other field left as
 * it starts: the tax code built from the salary, no pension, no student loan.
 * @returns One row for each salary, lowest first, or the payroll's message for the first salary
 *   it cannot work out
 */
export function takeHomeAtCommonSalaries(taxYear: TaxYear): Result<readonly CommonSalaryRow[]> {
	const rows: CommonSalaryRow[] = [];
	for (const yearlySalaryPence of COMMON_SALARIES_PENCE) {
		const restOfUk = monthlyTakeHome(yearlySalaryPence, taxYear, false);
		if (!restOfUk.success) {
			return restOfUk;
		}
		const scottish = monthlyTakeHome(yearlySalaryPence, taxYear, true);
		if (!scottish.success) {
			return scottish;
		}
		rows.push({ yearlySalaryPence, restOfUk: restOfUk.data, scottish: scottish.data });
	}
	return { success: true, data: rows };
}

function monthlyTakeHome(
	yearlySalaryPence: number,
	taxYear: TaxYear,
	isScottish: boolean
): Result<TakeHomeFigures> {
	const takeHome = calculateTakeHome({
		yearlySalaryPence,
		payFrequency: 'monthly',
		taxYear,
		isScottish
	});
	if (!takeHome.success) {
		return takeHome;
	}
	return {
		success: true,
		data: {
			monthlyPence: takeHome.data.payslip.takeHomePence,
			yearlyPence: takeHome.data.year.takeHomePence
		}
	};
}
