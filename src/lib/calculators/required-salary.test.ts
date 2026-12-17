import type { Pension } from '#lib/payroll/pension.ts';
import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	noSuchDCodeMessage,
	REQUIRED_SALARY_PENSION_MESSAGE,
	REQUIRED_SALARY_SCAN_MESSAGE,
	requiredSalaryNoAnswerMessage
} from '#lib/errors.ts';
import { runPayrollYear } from '#lib/payroll/payroll.ts';
import { readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed, SWEEP_TIMEOUT_MS } from '#lib/testing.ts';
import { findRequiredSalary, type RequiredSalaryInput } from './required-salary.ts';
import { calculateTakeHome } from './results.ts';

// 2026 to 2027's figures for the rest of the UK: GOV.UK's "Rates and thresholds for employers
// 2026 to 2027", "Income Tax rates and allowances for current and previous tax years" for the
// income limit, table 9.2 of HMRC's NI guidance for software developers 2026 to 2027 v1.1
// and Appendix A of the Specification for PAYE Tax Table Routines v24.0, read 1 and 2
// December 2026, sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April
// 2026", and the Pensions Regulator's "Automatic enrolment earnings thresholds" with article 3
// of SI 2021/314, read 4 December 2026. Written out so that these tests do not change when the
// year's data does
const YEAR_2026_TO_2027: TaxYear = {
	startYear: 2026,
	label: '2026 to 2027',
	personalAllowancePence: 1_257_000,
	taperThresholdPence: 10_000_000,
	restOfUkBands: [
		{ upToPence: 3_770_000, rateBp: 2000 },
		{ upToPence: 12_514_000, rateBp: 4000 },
		{ rateBp: 4500 }
	],
	scottishBands: [
		{ upToPence: 396_700, rateBp: 1900 },
		{ upToPence: 1_695_600, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	nationalInsuranceThresholds: {
		weekly: { primaryThresholdPence: 24_200, upperEarningsLimitPence: 96_700 },
		'two-weekly': { primaryThresholdPence: 48_400, upperEarningsLimitPence: 193_400 },
		'four-weekly': { primaryThresholdPence: 96_700, upperEarningsLimitPence: 386_700 },
		monthly: { primaryThresholdPence: 104_800, upperEarningsLimitPence: 418_900 }
	},
	nationalInsuranceMainRateBp: 800,
	nationalInsuranceAdditionalRateBp: 200,
	// The annual upper earnings limit, on GOV.UK's "Rates and thresholds for employers 2026 to
	// 2027", read 4 December 2026
	yearlyUpperEarningsLimitPence: 5_027_000,
	// The annual upper secondary threshold (under 21) on the same page, read 9 December 2026
	yearlyUpperSecondaryThresholdPence: 5_027_000,
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
		{ plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
	],
	postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
	// The yearly figures are those of sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9
	// December 2026
	pensionThresholds: {
		yearly: {
			qualifyingEarningsLowerLimitPence: 624_000,
			earningsTriggerPence: 1_000_000,
			qualifyingEarningsUpperLimitPence: 5_027_000
		},
		weekly: {
			qualifyingEarningsLowerLimitPence: 12_000,
			earningsTriggerPence: 19_200,
			qualifyingEarningsUpperLimitPence: 96_700
		},
		'two-weekly': {
			qualifyingEarningsLowerLimitPence: 24_000,
			earningsTriggerPence: 38_400,
			qualifyingEarningsUpperLimitPence: 193_400
		},
		'four-weekly': {
			qualifyingEarningsLowerLimitPence: 48_000,
			earningsTriggerPence: 76_800,
			qualifyingEarningsUpperLimitPence: 386_700
		},
		monthly: {
			qualifyingEarningsLowerLimitPence: 52_000,
			earningsTriggerPence: 83_300,
			qualifyingEarningsUpperLimitPence: 418_900
		}
	},
	// Section 20(1)(b) and (c) of the Pensions Act 2008, read 9 December 2026
	minimumTotalPensionContributionBp: 800,
	minimumEmployerPensionContributionBp: 300
};

const PLAN_2: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: false };
const PLAN_2_AND_POSTGRADUATE: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: true };
const PLAN_4_AND_POSTGRADUATE: StudentLoans = { plans: ['plan-4'], hasPostgraduateLoan: true };

function employerScheme(relief: 'net-pay' | 'relief-at-source', rateBp: number): Pension {
	return {
		type: 'employer-scheme',
		relief,
		contribution: { kind: 'percentage', rateBp, base: 'gross-pay' }
	};
}

function automaticEnrolment(relief: 'net-pay' | 'relief-at-source', rateBp: number): Pension {
	return {
		type: 'automatic-enrolment',
		relief,
		contribution: { kind: 'percentage', rateBp, base: 'qualifying-earnings' }
	};
}

describe('findRequiredSalary', () => {
	// Worked by hand: £28,442 takes home £24,000.40, at least 12 × £2,000 = £24,000, and £28,441
	// takes home £23,999.52
	it('should find the lowest salary that meets a target of £2,000 a month', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(2_844_200);
		expect(requiredSalary.yearlyTargetPence).toBe(2_400_000);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(2_400_040);
		expect(requiredSalary.paydaysBelowTargetCount).toBe(0);
		expect(requiredSalary.largestShortfallPence).toBe(0);
	});

	// Bisection alone lands on £30,059, and the scan, £118 wide on Plan 2 monthly, reaches back to
	// £30,042, which takes home £25,104.32 against 12 × £2,092 = £25,104. Months 5 and 9 take home
	// £2,091.86, 14 pence below the target, as their tax is £291.20 rather than £291
	it('should scan back below the bisection and count the months below a target of £2,092 a month', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 209_200,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(3_004_200);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(2_510_432);
		expect(requiredSalary.paydaysBelowTargetCount).toBe(2);
		expect(requiredSalary.largestShortfallPence).toBe(14);
	});

	// Worked by hand on the Scottish rates, where the months fall short by different amounts and
	// the first is not the largest. £17,290 pays £1,440.83 a month, £17,289.96 a year, with NI of
	// 392.83 × 8% = 31.4264, so £31.43. S1257L frees £1,048.26 a month, so taxable pay to date is
	// 392.57 × the month, cut to whole pounds, and tax to date is 20% of it less 1% of the starter
	// band to date, £3,967 × the month ÷ 12, cut to the penny: £75.09, £150.38, £225.48, £300.77,
	// £375.87, £451.16, £526.25, £601.55, £676.84, £751.94, £827.23 and £902.33. So months 2, 4, 6,
	// 9 and 11 take £75.29 and month 8 takes £75.30, and take home £1,334.11 and £1,334.10, 6 and
	// 7 pence below the target, while the other six take £75.09 or £75.10. The year takes home
	// £17,289.96 − £902.33 − £377.16 = £16,010.47, at least 12 × £1,334.17 = £16,010.04. £17,289
	// pays £1,440.75 a month: tax £4,709 × 20% − £39.67 = £902.13, NI 31.42 × 12 = £377.04, takes
	// home £16,009.83
	it('should count the months below a target and give the largest shortfall of them', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 133_417,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				isScottish: true
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(1_729_000);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(1_601_047);
		expect(requiredSalary.paydaysBelowTargetCount).toBe(6);
		expect(requiredSalary.largestShortfallPence).toBe(7);
	});

	// Other scan widths, each through a target where bisection alone lands above the answer and the
	// scan reaches back, worked by hand on code 1257L's free pay of £12,579.12 a year monthly and
	// £12,579.84 weekly, with NI's tenth of a penny of 6 or more rounding up.
	//
	// Monthly, Plan 2 and the postgraduate loan, a scan of £200, target £1,565, so £18,780 a year.
	// £21,192 pays £1,766.00 a month: tax £8,612 × 20% = £1,722.40, NI 718 × 8% = £57.44, × 12 =
	// £689.28, and the postgraduate loan 16 × 6% = £0.96, so £0, takes home £18,780.32. £21,191
	// pays £1,765.92, £21,191.04 a year: tax £1,722.20, NI 57.4336, so £57.43, × 12 = £689.16,
	// takes home £18,779.68. Bisection lands on £21,209, £1,767.42 a month, £21,209.04 a year: tax
	// £8,629 × 20% = £1,725.80, NI 57.5536, so £57.55, × 12 = £690.60, the loan 17.42 × 6% =
	// 1.0452, so £1, × 12 = £12, takes home £18,780.64, while £21,208, £21,207.96 a year, takes
	// home £18,779.76 (tax £1,725.60, NI £690.60, loan £12).
	//
	// Weekly, the same loans, a scan of £722, target £1,603, so £19,236 a year. £21,824 pays
	// £419.69 a week, £21,823.88 a year: tax £9,244 × 20% = £1,848.80, NI 177.69 × 8% = 14.2152, so
	// £14.21, × 52 = £738.92, the loan 15.85 × 6%, so £0, takes home £19,236.16. £21,823 pays
	// £419.67, £21,822.84 a year: tax £1,848.60, NI 14.2136, so £14.21, takes home £19,235.32.
	// Bisection lands on £21,897, £421.10 a week, £21,897.20 a year: tax £9,317 × 20% = £1,863.40,
	// NI 14.328, so £14.33, × 52 = £745.16, the loan 17.26 × 6% = 1.0356, so £1, × 52 = £52, takes
	// home £19,236.64, while £21,896, £421.08 a week, takes home £19,235.80 (tax £1,863.20, NI
	// 14.3264, so £14.33).
	//
	// Monthly, Plan 2, net pay 5%, a scan of £126, target £1,966, so £23,592 a year. £29,515 pays
	// £2,459.58 a month: pension 122.979, so £122.98, pay for tax £2,336.60, £28,039.20 a year, tax
	// £15,460 × 20% = £3,092.00, NI 1,411.58 × 8% = 112.9264, so £112.93, × 12 = £1,355.16, the
	// loan 10.83 × 9%, so £0: £29,514.96 less £1,475.76 less £3,092.00 less £1,355.16 = £23,592.04.
	// £29,514 pays £2,459.50: pension 122.975, so £122.98, pay for tax £28,038.24 a year, tax
	// £3,091.80, NI £112.92 × 12 = £1,355.04, takes home £23,591.40. Bisection lands on £29,533,
	// £2,461.08 a month: pension £123.05, pay for tax £28,056.36 a year, tax £15,477 × 20% =
	// £3,095.40, NI 113.0464, so £113.05, × 12 = £1,356.60, the loan 12.33 × 9% = 1.1097, so £1, ×
	// 12 = £12, takes home £23,592.36, while £29,532, £2,461.00 a month, takes home £23,591.72 (tax
	// £3,095.20, NI £1,356.48, loan £12).
	//
	// Monthly, no loans, a scan of £58, target £5,716, so £68,592 a year. £100,080 pays £8,340.00 a
	// month: adjusted net income £80 over £100,000 leaves an allowance of £12,530, code 1253T, free
	// pay £211.59 + £833.34 = £1,044.93 a month, £12,539.16 a year, tax £7,540 + £49,840 × 40% =
	// £27,476.00, NI £251.28 + 4,151 × 2% = £334.30, × 12 = £4,011.60, takes home £68,592.40.
	// £100,079, £100,079.04 a year, keeps code 1253T: taxable pay £87,539, tax £27,475.60, NI
	// 83.0184, so £83.02, the same £4,011.60, takes home £68,591.84. Bisection lands on £100,087,
	// £100,086.96 a year: allowance £12,527, code 1252T, free pay £210.75 + £833.34 = £1,044.09 a
	// month, £12,529.08 a year, taxable pay £87,557, tax £27,482.80, NI 83.0316, so £83.03, £334.31
	// × 12 = £4,011.72, takes home £68,592.44, while £100,086, also 1252T, takes home £68,591.88
	// (tax £27,482.40, NI £4,011.72).
	//
	// Monthly, Plan 2 and the postgraduate loan, relief at source 10%, a scan of £472, target
	// £1,424, so £17,088 a year. £21,197 pays £1,766.42 a month, £21,197.04 a year: the gross
	// contribution 176.642, so £176.64, HMRC's part 35.328, so £35.33, the worker's £141.31, × 12 =
	// £1,695.72, tax £8,617 × 20% = £1,723.40, NI 718.42 × 8% = 57.4736, so £57.47, × 12 = £689.64,
	// the loan 16.42 × 6%, so £0, takes home £17,088.28. £21,196 pays £1,766.33, £21,195.96 a year:
	// gross £176.63, HMRC £35.33, worker £141.30, × 12 = £1,695.60, tax £1,723.20, NI 57.4664, so
	// £57.47, takes home £17,087.52. Bisection lands on £21,216, £1,768.00 a month: gross £176.80,
	// HMRC £35.36, worker £141.44, × 12 = £1,697.28, tax £8,636 × 20% = £1,727.20, NI £57.60 × 12 =
	// £691.20, the loan 18 × 6% = 1.08, so £1, × 12 = £12, takes home £17,088.32, while £21,215,
	// £1,767.92 a month, takes home £17,087.80 (worker £141.43, tax £1,727.00, NI 57.5936, so
	// £57.59, loan £12).
	it.for<{
		row: string;
		payFrequency: PayFrequency;
		studentLoans?: StudentLoans;
		pension?: Pension;
		monthlyTargetPence: number;
		yearlySalaryPence: number;
		takeHomePence: number;
	}>([
		{
			row: 'monthly with both loans',
			payFrequency: 'monthly',
			studentLoans: PLAN_2_AND_POSTGRADUATE,
			monthlyTargetPence: 156_500,
			yearlySalaryPence: 2_119_200,
			takeHomePence: 1_878_032
		},
		{
			row: 'weekly with both loans',
			payFrequency: 'weekly',
			studentLoans: PLAN_2_AND_POSTGRADUATE,
			monthlyTargetPence: 160_300,
			yearlySalaryPence: 2_182_400,
			takeHomePence: 1_923_616
		},
		{
			row: 'monthly with Plan 2 and net pay of 5%',
			payFrequency: 'monthly',
			studentLoans: PLAN_2,
			pension: employerScheme('net-pay', 500),
			monthlyTargetPence: 196_600,
			yearlySalaryPence: 2_951_500,
			takeHomePence: 2_359_204
		},
		{
			row: 'monthly with no loans',
			payFrequency: 'monthly',
			monthlyTargetPence: 571_600,
			yearlySalaryPence: 10_008_000,
			takeHomePence: 6_859_240
		},
		{
			row: 'monthly with both loans and relief at source of 10%',
			payFrequency: 'monthly',
			studentLoans: PLAN_2_AND_POSTGRADUATE,
			pension: employerScheme('relief-at-source', 1000),
			monthlyTargetPence: 142_400,
			yearlySalaryPence: 2_119_700,
			takeHomePence: 1_708_828
		}
	])(
		'should scan back below the bisection to $yearlySalaryPence pence $row',
		({
			payFrequency,
			studentLoans,
			pension,
			monthlyTargetPence,
			yearlySalaryPence,
			takeHomePence
		}) => {
			const requiredSalary = mustSucceed(
				findRequiredSalary({
					monthlyTargetPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					studentLoans,
					pension
				})
			);
			expect(requiredSalary.yearlySalaryPence).toBe(yearlySalaryPence);
			expect(requiredSalary.takeHome.year.takeHomePence).toBe(takeHomePence);
		}
	);

	// Weekly payslips are not a month's pay, so none is set beside the monthly target, though each
	// takes home less than it: weekly with both loans, £21,824 takes home £19,236.16 over 52 weeks
	it('should count no payday below the target on weekly pay', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 160_300,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE
			})
		);
		expect(requiredSalary.paydaysBelowTargetCount).toBe(0);
	});

	// Monthly with Plan 2 and the postgraduate loan and a built code, take-home pay rises with the
	// salary only while the smallest gain is above 0: relief at source is refused at 27%, 0.155 −
	// 0.575 × 0.27 = −0.00025, and net pay from 57.5%, 0.23 − 0.4 × 0.575 = 0. Relief at source of
	// 30% and 40% are further along the same line, 0.155 − 0.575 × r
	it.for<{ row: string; pension: Pension }>([
		{ row: 'relief at source of 27%', pension: employerScheme('relief-at-source', 2700) },
		{ row: 'net pay of 57.5%', pension: employerScheme('net-pay', 5750) }
	])('should refuse $row, under which take-home pay falls', ({ pension }) => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension
			})
		).toEqual({ success: false, error: REQUIRED_SALARY_PENSION_MESSAGE });
	});

	// The rows just inside: relief at source of 26% gives 0.155 − 0.575 × 0.26 = 0.0055, and net
	// pay of 57% gives 0.23 − 0.4 × 0.57 = 0.002, so with a largest fall of £46 the scans are
	// £8,364 and £23,000
	it.for<{ row: string; pension: Pension }>([
		{ row: 'relief at source of 26%', pension: employerScheme('relief-at-source', 2600) },
		{ row: 'net pay of 57%', pension: employerScheme('net-pay', 5700) }
	])('should find a salary with $row and both loans', ({ pension }) => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension
			}).success
		).toBe(true);
	});

	// A typed code meets one band for the smallest gain g, beside 8% NI, which a relief at source
	// rate r brings to 0 at 0.92 − t − 0.8 × r = 0, monthly with no loans. A K code meets the
	// overriding limit, t = 50%, where g is 0.42 with no pension, so 52.5% is refused and 52%, g
	// 0.004, a scan of £22 ÷ 0.004 = £5,500, is not. A number code has t = 40%, so 65% and 64%; BR
	// has 20%, so 90% and 89%; and D1 has 45%, so 58.75% and 58%. Each row's zero stands in for a K
	// code's own scan width: with a K code and no loans, take-home pay rises with every pound at
	// the targets tried, so bisection alone finds the answer there and no row shows the scan
	it.for<{ code: string; rateBp: number }>([
		{ code: 'K475', rateBp: 5250 },
		{ code: '1257L', rateBp: 6500 },
		{ code: 'BR', rateBp: 9000 },
		{ code: 'D1', rateBp: 5875 }
	])(
		'should refuse relief at source of $rateBp basis points with code $code',
		({ code, rateBp }) => {
			const taxCode = must(mustSucceed(readTaxCode(code, [YEAR_2026_TO_2027], false)));
			expect(
				findRequiredSalary({
					monthlyTargetPence: 200_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode,
					pension: employerScheme('relief-at-source', rateBp)
				})
			).toEqual({ success: false, error: REQUIRED_SALARY_PENSION_MESSAGE });
		}
	);

	it.for<{ code: string; rateBp: number }>([
		{ code: 'K475', rateBp: 5200 },
		{ code: '1257L', rateBp: 6400 },
		{ code: 'BR', rateBp: 8900 },
		{ code: 'D1', rateBp: 5800 }
	])(
		'should find a salary with relief at source of $rateBp basis points and code $code',
		({ code, rateBp }) => {
			const taxCode = must(mustSucceed(readTaxCode(code, [YEAR_2026_TO_2027], false)));
			expect(
				findRequiredSalary({
					monthlyTargetPence: 200_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode,
					pension: employerScheme('relief-at-source', rateBp)
				}).success
			).toBe(true);
		}
	);

	// A typed code stays the same at every salary tried. Monthly, a target of £1,000 a month,
	// £12,000 a year, worked by hand. Under BR, £15,270 pays £1,272.50 a month: tax £15,270 × 20% =
	// £3,054.00, NI (1,272.50 − 1,048) × 8% = £17.96, × 12 = £215.52, so it takes home £12,000.48.
	// £15,269 pays £1,272.42, £15,269.04 a year: tax £15,269 × 20% = £3,053.80, NI 224.42 × 8% =
	// 17.9536, so £17.95, × 12 = £215.40, so it takes home £11,999.84. With the field blank,
	// £12,000 pays £1,000.00 a month, below 1257L's free pay of £1,048.26 and the primary threshold
	// of £1,048, so it takes home £12,000.00, while £11,999 pays £999.92, £11,999.04 a year
	it.for<{ label: string; code?: string; yearlySalaryPence: number; takeHomePence: number }>([
		{ label: 'code BR', code: 'BR', yearlySalaryPence: 1_527_000, takeHomePence: 1_200_048 },
		{ label: 'the code field blank', yearlySalaryPence: 1_200_000, takeHomePence: 1_200_000 }
	])(
		'should find $yearlySalaryPence pence for £1,000 a month with $label',
		({ code, yearlySalaryPence, takeHomePence }) => {
			const taxCode =
				code === undefined
					? undefined
					: must(mustSucceed(readTaxCode(code, [YEAR_2026_TO_2027], false)));
			const requiredSalary = mustSucceed(
				findRequiredSalary({
					monthlyTargetPence: 100_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			);
			expect(requiredSalary.yearlySalaryPence).toBe(yearlySalaryPence);
			expect(requiredSalary.takeHome.year.takeHomePence).toBe(takeHomePence);
		}
	);

	// A percentage of qualifying earnings stops growing at their upper limit, £4,189 a month, the
	// same as the upper earnings limit, so in the bands above it the contribution is fixed and
	// counts as 0, though under relief at source it still moves the taper into the 45% band.
	// Automatic enrolment, monthly, Plan 2 and the postgraduate loan, worked by hand from the
	// smallest gain. The basic rate band gives 0.92 − 0.15 − 0.2 − 0.8 × r = 0.57 − 0.8 × r under
	// relief at source, and 0.77 − n − 0.2 × (1 − n) = 0.57 − 0.8 × n under net pay; the bands
	// above the limit give 0.98 − 0.15 − 0.4 − 0.2 = 0.23 in the taper, 0.38 in the 45% band, and
	// 0.98 − 0.15 − 0.45 − 0.225 = 0.155 in the taper there under relief at source. So 71.25% is
	// refused either way, at 0.57 − 0.57 = 0
	it.for<{ relief: 'net-pay' | 'relief-at-source' }>([
		{ relief: 'relief-at-source' },
		{ relief: 'net-pay' }
	])(
		'should refuse automatic enrolment at 71.25% of qualifying earnings under $relief',
		({ relief }) => {
			expect(
				findRequiredSalary({
					monthlyTargetPence: 200_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					studentLoans: PLAN_2_AND_POSTGRADUATE,
					pension: automaticEnrolment(relief, 7125)
				})
			).toEqual({ success: false, error: REQUIRED_SALARY_PENSION_MESSAGE });
		}
	);

	// The same working: relief at source of 71% gives 0.57 − 0.568 = 0.002, a scan of £46 ÷ 0.002 =
	// £23,000; relief at source of 30% gives 0.155, £297; net pay of 57.5% gives 0.11, £419. The
	// last two are refused on gross pay
	it.for<{ relief: 'net-pay' | 'relief-at-source'; rateBp: number }>([
		{ relief: 'relief-at-source', rateBp: 7100 },
		{ relief: 'relief-at-source', rateBp: 3000 },
		{ relief: 'net-pay', rateBp: 5750 }
	])(
		'should find a salary with automatic enrolment at $rateBp basis points of qualifying earnings under $relief',
		({ relief, rateBp }) => {
			expect(
				findRequiredSalary({
					monthlyTargetPence: 200_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					studentLoans: PLAN_2_AND_POSTGRADUATE,
					pension: automaticEnrolment(relief, rateBp)
				}).success
			).toBe(true);
		}
	);

	// A made-up year: 2026 to 2027 with a top rate of 60%. A fixed relief at source contribution of
	// F a year lowers adjusted net income, so the taper runs from £100,000 + F to £125,140 + F of
	// salary, while payroll taxes the whole pay, and taxable pay passes £125,140 at £125,140 + F ÷
	// 3, where 1.5 × salary − £62,570 − F ÷ 2 = £125,140. From there to the taper's end, with Plan 2
	// and the postgraduate loan, £1 more salary changes take-home pay by 1 − 0.02 − 0.15 − 0.6 −
	// 0.3 = −0.07, so it falls
	const yearWithTopRateOf60: TaxYear = {
		...YEAR_2026_TO_2027,
		restOfUkBands: [
			{ upToPence: 3_770_000, rateBp: 2000 },
			{ upToPence: 12_514_000, rateBp: 4000 },
			{ rateBp: 6000 }
		]
	};

	it('should refuse a fixed relief at source pension where the taper in the top band makes take-home pay fall', () => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: yearWithTopRateOf60,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension: {
					type: 'personal-pension',
					relief: 'relief-at-source',
					contribution: { kind: 'fixed', amountPence: 100_000, amountPeriod: 'monthly' }
				}
			})
		).toEqual({ success: false, error: REQUIRED_SALARY_PENSION_MESSAGE });
	});

	// Weekly, Plan 2 and the postgraduate loan, relief at source: D is 52 × 3 + 10 = £166, and g
	// is 0.155 − 0.575 × r. At 26.67%, g is 0.0016475 and the scan £100,759 wide, past the limit
	// of £100,000, set by timing the search on this case, as constants.ts records. At 26.66%, g
	// is 0.001705 and the scan £97,361, inside it. There a target of £100 a month, £1,200 a year,
	// needs £1,526: £29.35 a week, gross contribution 7.82471, so £7.82, HMRC's part £1.56, the
	// worker's £6.26, no tax, NI or loan, so £23.09 × 52 = £1,200.68. £1,525 pays £29.33, with the
	// same £7.82 and £6.26, so £23.07 × 52 = £1,199.64. The scan stops at £0, so this answer is
	// quick
	it('should refuse relief at source of 26.67%, whose scan passes the limit', () => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 10_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension: employerScheme('relief-at-source', 2667)
			})
		).toEqual({ success: false, error: REQUIRED_SALARY_SCAN_MESSAGE });
	});

	it('should find a salary when the scan is just inside the limit', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 10_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension: employerScheme('relief-at-source', 2666)
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(152_600);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(120_068);
	});

	// D2 is not a code outside Scotland, and the search says so before it tries a salary. The code
	// is written out, since readTaxCode turns it away for the year
	it('should refuse a D code the year does not hold', () => {
		const codeD2: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 3,
			isCumulative: true,
			isWelsh: false,
			label: 'D2'
		};
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode: codeD2
			})
		).toEqual({ success: false, error: noSuchDCodeMessage(2, false) });
	});

	// £1,000,000 a month is £12,000,000 a year, more than the £10,000,000 salary at the cap pays
	// before any deduction
	it('should say when no salary meets the target', () => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 100_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		).toEqual({ success: false, error: requiredSalaryNoAnswerMessage('£10,000,000') });
	});

	// A made-up year: 2026 to 2027 with a Plan 2 threshold of £30,399.96, £2,533.33 a month, so
	// that the loan at the cap is £1 a month more than £1 lower. Monthly, code built as 0T:
	// - £10,000,000 pays £833,333.33 a month, £9,999,999.96 a year: tax £42,516 + £9,874,859 × 45%
	//   = £4,486,202.55; NI £251.28 + 829,144.33 × 2% = 16,582.8866, so £16,582.89, £16,834.17 ×
	//   12 = £202,010.04; the loan 830,800 × 9% = £74,772.00 exactly, × 12 = £897,264. It takes
	//   home £4,414,523.37.
	// - £9,999,999 pays £833,333.25, £9,999,999.00 a year: the same tax; NI 16,582.885, so
	//   £16,582.88, £202,009.92; the loan 74,771.9928, so £74,771, × 12 = £897,252. It takes home
	//   £4,414,534.53.
	// - £9,999,998 pays £833,333.17, £9,999,998.04 a year: tax £4,486,202.10, NI £202,009.92 and
	//   the loan £897,252, so it takes home £4,414,534.02.
	// A target of £367,877.84 a month is £4,414,534.08 a year, which the cap misses, so there is
	// no bisection, and the scan finds £9,999,999. Below it each pound takes home about 44p less,
	// with the loan at £74,771 a month across the scan's £118. £367,877.88 is £4,414,534.56 a
	// year, more than both, so no salary meets it
	const yearWithLoanStepAtCap: TaxYear = {
		...YEAR_2026_TO_2027,
		studentLoanPlans: [{ plan: 'plan-2', yearlyThresholdPence: 3_039_996, rateBp: 900 }]
	};

	it('should find a salary below the cap when the cap takes home less', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 36_787_784,
				payFrequency: 'monthly',
				taxYear: yearWithLoanStepAtCap,
				studentLoans: PLAN_2
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(999_999_900);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(441_453_453);
	});

	it('should say when no salary meets a target above the cap and the pound below it', () => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 36_787_788,
				payFrequency: 'monthly',
				taxYear: yearWithLoanStepAtCap,
				studentLoans: PLAN_2
			})
		).toEqual({ success: false, error: requiredSalaryNoAnswerMessage('£10,000,000') });
	});

	// A personal pension of £1,000 a month, gross, of which the worker pays £800, and a target of
	// £300 a month, £3,600 a year. The bisection tries £9,765, (0 + £19,531) ÷ 2 rounded down,
	// whose £813.75 a month cannot pay £1,000, and takes it as a miss. £13,442 pays £1,120.17 a
	// month, £13,442.04 a year: tax £862 × 20% = £172.40, NI 72.17 × 8% = 5.7736, so £5.77, × 12 =
	// £69.24, so it takes home £13,442.04 less £172.40, £69.24 and £9,600 = £3,600.40. £13,441,
	// £13,440.96 a year, takes home £3,599.52: tax £861 × 20% = £172.20, NI 5.7664, so £5.77
	it('should take a salary too low to pay a fixed pension as a miss', () => {
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 30_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: {
					type: 'personal-pension',
					relief: 'relief-at-source',
					contribution: { kind: 'fixed', amountPence: 100_000, amountPeriod: 'monthly' }
				}
			})
		);
		expect(requiredSalary.yearlySalaryPence).toBe(1_344_200);
		expect(requiredSalary.takeHome.year.takeHomePence).toBe(360_040);
	});

	// Across targets from £500 to £20,000 a month in steps of £137, the answer's year meets 12 ×
	// the target and the pound below it does not. A row takes up to about two seconds on a recent
	// desktop computer while the whole suite runs, so it gets 30 seconds, not the default 5
	it.for<{ payFrequency: PayFrequency; loans: string; studentLoans?: StudentLoans }>([
		{ payFrequency: 'monthly', loans: 'no loan' },
		{ payFrequency: 'weekly', loans: 'no loan' },
		{ payFrequency: 'monthly', loans: 'Plan 2', studentLoans: PLAN_2 },
		{ payFrequency: 'weekly', loans: 'Plan 2', studentLoans: PLAN_2 }
	])(
		'should find the lowest salary across a sweep of targets on $payFrequency pay with $loans',
		{ timeout: SWEEP_TIMEOUT_MS },
		({ payFrequency, studentLoans }) => {
			const failures: number[] = [];
			for (
				let monthlyTargetPence = 50_000;
				monthlyTargetPence <= 2_000_000;
				monthlyTargetPence += 13_700
			) {
				const options = { payFrequency, taxYear: YEAR_2026_TO_2027, studentLoans };
				const requiredSalary = mustSucceed(findRequiredSalary({ ...options, monthlyTargetPence }));
				const poundBelow = mustSucceed(
					calculateTakeHome({
						...options,
						yearlySalaryPence: requiredSalary.yearlySalaryPence - 100
					})
				);
				if (
					requiredSalary.takeHome.year.takeHomePence < requiredSalary.yearlyTargetPence ||
					poundBelow.year.takeHomePence >= requiredSalary.yearlyTargetPence
				) {
					failures.push(monthlyTargetPence);
				}
			}
			expect(failures).toEqual([]);
		}
	);
});

describe('findRequiredSalary for a Scottish taxpayer', () => {
	// The smallest gain on the Scottish bands, worked by hand as above, monthly with Plan 2 and
	// the postgraduate loan and a built code. The higher rate of 42% starts at £43,662 of pay,
	// below the upper earnings limit of £50,270, so it meets 8% NI: 0.92 − 0.15 − 0.42 = 0.35.
	// The taper falls in the advanced band, 0.98 − 0.15 − 0.45 − 0.225 = 0.155, and under relief
	// at source in the top band too, 0.98 − 0.15 − 0.48 − 0.24 = 0.11. Relief at source of r on
	// gross pay gives 0.35 − 0.8 × r, 0.155 − 0.575 × r and 0.11 − 0.56 × r, so 19.65% is refused,
	// at −0.00004. Net pay of n gives 0.35 − 0.58 × n, 0.155 − 0.325 × n and 0.35 − 0.52 × n, so
	// 47.7% is refused, at −0.000025. Automatic enrolment stops at the upper earnings limit, so
	// under relief at source only 0.35 − 0.8 × r changes, and 43.75% is refused, at 0
	it.for<{ row: string; pension: Pension }>([
		{ row: 'relief at source of 19.65%', pension: employerScheme('relief-at-source', 1965) },
		{ row: 'net pay of 47.7%', pension: employerScheme('net-pay', 4770) },
		{
			row: 'automatic enrolment by relief at source of 43.75%',
			pension: automaticEnrolment('relief-at-source', 4375)
		}
	])('should refuse $row, under which take-home pay falls', ({ pension }) => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension,
				isScottish: true
			})
		).toEqual({ success: false, error: REQUIRED_SALARY_PENSION_MESSAGE });
	});

	// The rows just inside, with a largest fall of £46: relief at source of 19% gives 0.11 − 0.56
	// × 0.19 = 0.0036, a scan of £12,778; net pay of 47% gives 0.155 − 0.325 × 0.47 = 0.00225,
	// £20,445; and automatic enrolment at 43% gives 0.35 − 0.8 × 0.43 = 0.006, £7,667
	it.for<{ row: string; pension: Pension }>([
		{ row: 'relief at source of 19%', pension: employerScheme('relief-at-source', 1900) },
		{ row: 'net pay of 47%', pension: employerScheme('net-pay', 4700) },
		{
			row: 'automatic enrolment by relief at source of 43%',
			pension: automaticEnrolment('relief-at-source', 4300)
		}
	])('should find a salary with $row and both loans', ({ pension }) => {
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: PLAN_2_AND_POSTGRADUATE,
				pension,
				isScottish: true
			}).success
		).toBe(true);
	});

	// A typed Scottish code, monthly with no loans, as the typed codes above. S1257L meets the
	// higher rate beside 8% NI, 0.92 − 0.42 − 0.8 × r, which automatic enrolment brings to 0 at
	// 62.5%, since its contribution stops at the upper earnings limit. It meets the top rate
	// beside 2% NI as well, 0.98 − 0.48 − 0.8 × r, the same sum in the years offered, so a
	// made-up year with a Scottish top rate of 60% tells the two apart: 0.38 − 0.8 × r, which a
	// percentage of gross pay brings to 0 at 47.5%. SD3 meets 48% beside 8% NI, 0.44 − 0.8 × r,
	// which is 0 at 55%. The emergency code has no S, so its payslips meet the rest-of-UK higher
	// rate beside 8% NI, 0.92 − 0.40 − 0.8 × r, which is 0 at 65%, and 62.5% still finds a salary
	const yearWithScottishTopRateOf60: TaxYear = {
		...YEAR_2026_TO_2027,
		scottishBands: [...YEAR_2026_TO_2027.scottishBands.slice(0, -1), { rateBp: 6000 }]
	};

	it.for<{ row: string; code: string; taxYear: TaxYear; refused: Pension; found: Pension }>([
		{
			row: 'S1257L beside the main NI rate',
			code: 'S1257L',
			taxYear: YEAR_2026_TO_2027,
			refused: automaticEnrolment('relief-at-source', 6250),
			found: automaticEnrolment('relief-at-source', 6200)
		},
		{
			row: 'S1257L in a top band of 60%',
			code: 'S1257L',
			taxYear: yearWithScottishTopRateOf60,
			refused: employerScheme('relief-at-source', 4750),
			found: employerScheme('relief-at-source', 4700)
		},
		{
			row: 'SD3',
			code: 'SD3',
			taxYear: YEAR_2026_TO_2027,
			refused: employerScheme('relief-at-source', 5500),
			found: employerScheme('relief-at-source', 5400)
		},
		{
			row: '1257L M1 under Scotland',
			code: '1257L M1',
			taxYear: YEAR_2026_TO_2027,
			refused: automaticEnrolment('relief-at-source', 6500),
			found: automaticEnrolment('relief-at-source', 6250)
		}
	])(
		'should refuse relief at source at the rate that stops take-home pay rising, and not below it, on $row',
		({ code, taxYear, refused, found }) => {
			const options: RequiredSalaryInput = {
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear,
				taxCode: must(mustSucceed(readTaxCode(code, [taxYear], true))),
				isScottish: true
			};
			expect(findRequiredSalary({ ...options, pension: refused })).toEqual({
				success: false,
				error: REQUIRED_SALARY_PENSION_MESSAGE
			});
			expect(findRequiredSalary({ ...options, pension: found }).success).toBe(true);
		}
	);

	// SD4 is not a Scottish code, and the search says so before it tries a salary. The code is
	// written out, since readTaxCode turns it away for the year
	it('should refuse a Scottish D code the year does not hold', () => {
		const codeSD4: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 6,
			isCumulative: true,
			isWelsh: false,
			label: 'SD4'
		};
		expect(
			findRequiredSalary({
				monthlyTargetPence: 200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode: codeSD4,
				isScottish: true
			})
		).toEqual({ success: false, error: noSuchDCodeMessage(4, true) });
	});

	// A check by brute force. Every whole pound of salary from £0 to £140,000, past the taper
	// and into the top band, runs a payroll year in turn, so the first of them whose year
	// reaches 12 × a target is the lowest salary that does. The search must give that salary for
	// every target from £500 a month in steps of £37, as far as £140,000 reaches. The rows cover
	// a built code and typed ones, with and without loans and with a pension under each kind of
	// relief. The weekly row takes up to about eight seconds on a recent desktop computer while
	// the whole suite runs, so each row gets 30 seconds
	it.for<{
		row: string;
		payFrequency: PayFrequency;
		code?: string;
		studentLoans?: StudentLoans;
		pension?: Pension;
	}>([
		{ row: 'weekly with no loan or pension', payFrequency: 'weekly' },
		{
			row: 'monthly with Plan 4 and the postgraduate loan',
			payFrequency: 'monthly',
			studentLoans: PLAN_4_AND_POSTGRADUATE
		},
		{
			row: 'monthly with Plan 4, the postgraduate loan and relief at source of 5%',
			payFrequency: 'monthly',
			studentLoans: PLAN_4_AND_POSTGRADUATE,
			pension: employerScheme('relief-at-source', 500)
		},
		{
			row: 'monthly with Plan 2 and net pay of 5%',
			payFrequency: 'monthly',
			studentLoans: PLAN_2,
			pension: employerScheme('net-pay', 500)
		},
		{
			row: 'monthly with salary sacrifice of 8%',
			payFrequency: 'monthly',
			pension: {
				type: 'salary-sacrifice',
				relief: 'salary-sacrifice',
				contribution: { kind: 'percentage', rateBp: 800, base: 'gross-pay' }
			}
		},
		{
			row: 'four-weekly with automatic enrolment by relief at source of 5%',
			payFrequency: 'four-weekly',
			pension: automaticEnrolment('relief-at-source', 500)
		},
		{
			row: 'monthly on S1257L with Plan 2',
			payFrequency: 'monthly',
			code: 'S1257L',
			studentLoans: PLAN_2
		},
		{
			row: 'monthly on SK475 with Plan 2',
			payFrequency: 'monthly',
			code: 'SK475',
			studentLoans: PLAN_2
		},
		{ row: 'monthly on SD1', payFrequency: 'monthly', code: 'SD1' },
		// The emergency code has no S, so its payslips use the rest-of-UK bands
		{
			row: 'monthly on 1257L M1 with Plan 2',
			payFrequency: 'monthly',
			code: '1257L M1',
			studentLoans: PLAN_2
		}
	])(
		'should find the lowest of all salaries across a sweep of targets, $row',
		{ timeout: SWEEP_TIMEOUT_MS },
		({ payFrequency, code, studentLoans, pension }) => {
			const options = {
				payFrequency,
				taxYear: YEAR_2026_TO_2027,
				taxCode:
					code === undefined
						? undefined
						: must(mustSucceed(readTaxCode(code, [YEAR_2026_TO_2027], true))),
				studentLoans,
				pension,
				isScottish: true
			};
			const failures: number[] = [];
			let monthlyTargetPence = 50_000;
			for (let salaryPounds = 0; salaryPounds <= 140_000; salaryPounds++) {
				const { year } = mustSucceed(
					runPayrollYear({ ...options, yearlySalaryPence: salaryPounds * 100 })
				);
				// Salaries are tried in rising order, so this one is the lowest for each target it is
				// the first to reach
				while (year.takeHomePence >= monthlyTargetPence * 12) {
					const requiredSalary = mustSucceed(
						findRequiredSalary({ ...options, monthlyTargetPence })
					);
					if (requiredSalary.yearlySalaryPence !== salaryPounds * 100) {
						failures.push(monthlyTargetPence);
					}
					monthlyTargetPence += 3700;
				}
			}
			expect(failures).toEqual([]);
			// The sweep must have reached the top band, where £140,000 takes home far more than this
			expect(monthlyTargetPence).toBeGreaterThan(400_000);
		}
	);
});
