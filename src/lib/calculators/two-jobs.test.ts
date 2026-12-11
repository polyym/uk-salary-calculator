import type { Pension } from '#lib/payroll/pension.ts';
import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	jobMessage,
	noSuchDCodeMessage,
	payCapMessage,
	PENSION_OVER_PAY_MESSAGE
} from '#lib/errors.ts';
import { readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { calculateTakeHome } from './results.ts';
import { calculateTwoJobs, type JobInput, type TwoJobsInput } from './two-jobs.ts';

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

// 2025 to 2026's tax and NI figures equal 2026 to 2027's but for the Scottish starter and basic
// bands, so only those, its dates and its loans differ. Its loans are sections 4.1 and 4.2 of
// HMRC's "Collection of student loans from 6 April 2025" and the Student Loans Company's "Previous
// annual repayment thresholds", read 4 December 2026, with no Plan 5
const YEAR_2025_TO_2026: TaxYear = {
	...YEAR_2026_TO_2027,
	startYear: 2025,
	label: '2025 to 2026',
	// Appendix B of the Specification for PAYE Tax Table Routines v24.0, read 11 December 2026
	scottishBands: [
		{ upToPence: 282_700, rateBp: 1900 },
		{ upToPence: 1_492_100, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
	]
};

const PLAN_2: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: false };

function monthlyJob(yearlySalaryPence: number, options: Partial<JobInput> = {}): JobInput {
	return { yearlySalaryPence, payFrequency: 'monthly', ...options };
}

// A job of £40,000 and a pension of £30,000, both paid monthly in 2026 to 2027, with Plan 2
const JOB_AND_PENSION: TwoJobsInput = {
	taxYear: YEAR_2026_TO_2027,
	studentLoans: PLAN_2,
	jobs: [monthlyJob(4_000_000), monthlyJob(3_000_000, { isPensionIncome: true })]
};

// Two jobs of £8,000 paid monthly in 2026 to 2027, each with automatic enrolment at 5% of
// qualifying earnings
const AUTOMATIC_ENROLMENT_5_NET_PAY: Pension = {
	type: 'automatic-enrolment',
	relief: 'net-pay',
	contribution: { kind: 'percentage', rateBp: 500, base: 'qualifying-earnings' }
};
const TWO_AUTOMATIC_ENROLMENTS: TwoJobsInput = {
	taxYear: YEAR_2026_TO_2027,
	jobs: [
		monthlyJob(800_000, { pension: AUTOMATIC_ENROLMENT_5_NET_PAY }),
		monthlyJob(800_000, { pension: AUTOMATIC_ENROLMENT_5_NET_PAY })
	]
};

describe('calculateTwoJobs', () => {
	// Worked by hand, each job paid monthly with both codes blank in 2026 to 2027, and one row in
	// 2025 to 2026. Each gives each job's tax for the year and both jobs' tax added up, the tax
	// owed for the year on both jobs together, and the difference, more than 0 when the payslips
	// take too little
	it.for<{
		row: string;
		taxYear: TaxYear;
		salariesPence: [number, number];
		taxPence: [number, number];
		combinedTaxPence: number;
		owedPence: number;
		differencePence: number;
	}>([
		{
			row: '£8,000 and £7,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [800_000, 700_000],
			taxPence: [0, 48_400],
			combinedTaxPence: 48_400,
			owedPence: 48_600,
			differencePence: 200
		},
		{
			row: '£22,000 and £1,800 in 2025 to 2026',
			taxYear: YEAR_2025_TO_2026,
			salariesPence: [2_200_000, 180_000],
			taxPence: [188_400, 36_000],
			combinedTaxPence: 224_400,
			owedPence: 224_599,
			differencePence: 199
		},
		{
			row: '£50,269 and £10,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [5_026_900, 1_000_000],
			taxPence: [753_780, 199_980],
			combinedTaxPence: 953_760,
			owedPence: 1_153_956,
			differencePence: 200_196
		},
		{
			row: '£50,270 and £10,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [5_027_000, 1_000_000],
			taxPence: [753_800, 399_960],
			combinedTaxPence: 1_153_760,
			owedPence: 1_154_000,
			differencePence: 240
		},
		{
			row: '£125,140 and £10,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [12_514_000, 1_000_000],
			taxPence: [4_251_560, 399_960],
			combinedTaxPence: 4_651_520,
			owedPence: 4_701_596,
			differencePence: 50_076
		},
		{
			row: '£125,141 and £10,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [12_514_100, 1_000_000],
			taxPence: [4_251_645, 449_955],
			combinedTaxPence: 4_701_600,
			owedPence: 4_701_645,
			differencePence: 45
		},
		{
			row: '£8,000 and £4,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [800_000, 400_000],
			taxPence: [0, 0],
			combinedTaxPence: 0,
			owedPence: 0,
			differencePence: 0
		},
		// Tax of £3,484 and £1,600 on 1257L and BR, against £5,086 owed
		{
			row: '£30,000 and £8,000',
			taxYear: YEAR_2026_TO_2027,
			salariesPence: [3_000_000, 800_000],
			taxPence: [348_400, 160_000],
			combinedTaxPence: 508_400,
			owedPence: 508_600,
			differencePence: 200
		}
	])(
		'should work the tax owed against the tax taken on jobs of $row',
		({ taxYear, salariesPence, taxPence, combinedTaxPence, owedPence, differencePence }) => {
			const { jobs, combinedYear, summary } = mustSucceed(
				calculateTwoJobs({
					taxYear,
					jobs: [monthlyJob(salariesPence[0]), monthlyJob(salariesPence[1])]
				})
			);
			expect(jobs.map(({ year }) => year.incomeTaxPence)).toEqual(taxPence);
			expect(combinedYear.incomeTaxPence).toBe(combinedTaxPence);
			expect(summary.taxOwed.taxPence).toBe(owedPence);
			expect(summary.taxDifferencePence).toBe(differencePence);
		}
	);

	// A Scottish taxpayer, worked by hand on the Scottish bands, each job paid monthly with both
	// codes blank. One choice covers both jobs: both codes start with S, and the tax owed is on
	// the Scottish bands.
	// £30,000 and £10,000: job 1's taxable income of £17,430 is past the basic band's £16,956,
	// so job 2 takes SD0. S1257L takes £3,351.53 + (£17,420 less £16,956) × 21% = £3,448.97, and
	// SD0 takes 21% of £9,999.96 cut to £9,999, £2,099.79. Together they owe £3,351.53 +
	// £10,473.96 × 21% = £5,551.06, £2.30 more.
	// £14,000 and £3,000: job 1's taxable income of £1,430 is in the starter band, which has no
	// flat-rate code, so job 2 takes SBR. S1257L takes 19% of £14,000.04 less £12,579.12, cut to
	// £1,420, £269.80, and SBR 20% of £3,000, £600.00. Together they owe £753.73 + £463.04 × 20%
	// = £846.33, so £23.47 was overpaid: SBR took the basic rate on £2,537 that owed the starter
	// rate
	it.for<{
		row: string;
		salariesPence: [number, number];
		codes: [string, string];
		taxPence: [number, number];
		owedPence: number;
		differencePence: number;
	}>([
		{
			row: '£30,000 and £10,000',
			salariesPence: [3_000_000, 1_000_000],
			codes: ['S1257L', 'SD0'],
			taxPence: [344_897, 209_979],
			owedPence: 555_106,
			differencePence: 230
		},
		{
			row: '£14,000 and £3,000',
			salariesPence: [1_400_000, 300_000],
			codes: ['S1257L', 'SBR'],
			taxPence: [26_980, 60_000],
			owedPence: 84_633,
			differencePence: -2347
		}
	])(
		'should work Scottish codes and tax owed on jobs of $row',
		({ salariesPence, codes, taxPence, owedPence, differencePence }) => {
			const { jobs, summary } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					isScottish: true,
					jobs: [monthlyJob(salariesPence[0]), monthlyJob(salariesPence[1])]
				})
			);
			expect(jobs.map(({ taxCode }) => taxCode.label)).toEqual(codes);
			expect(jobs.map(({ year }) => year.incomeTaxPence)).toEqual(taxPence);
			expect(summary.taxOwed.taxPence).toBe(owedPence);
			expect(summary.taxDifferencePence).toBe(differencePence);
		}
	);

	// A Scottish taxpayer with the emergency code 1257L M1 typed for job 1, £36,000, beside a job
	// of £10,000. The code has no S, so job 1's payslips use the rest-of-UK bands: £1,951 × 20% =
	// £390.20 a month, £4,682.40 a year. Job 2 keeps the code built as if both were blank, SD0,
	// and takes £9,999 × 21% = £2,099.79. The tax owed is on the Scottish bands, on £45,999.96
	// less £12,570 = £33,429.96: £753.73 + £2,597.80 + £2,968.56 + £2,337.96 × 42% = £981.94,
	// £7,302.03 in all
	it('should work a typed emergency code on the rest-of-UK bands in its own job alone', () => {
		const taxCode = must(mustSucceed(readTaxCode('1257L M1', [YEAR_2026_TO_2027], true)));
		const { jobs, summary } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				isScottish: true,
				jobs: [monthlyJob(3_600_000, { taxCode }), monthlyJob(1_000_000)]
			})
		);
		expect(jobs.map(({ taxCode }) => taxCode.label)).toEqual(['1257L M1', 'SD0']);
		expect(jobs.map(({ year }) => year.incomeTaxPence)).toEqual([468_240, 209_979]);
		expect(jobs.map((job) => job.isScottishOnRestOfUkBands)).toEqual([true, false]);
		expect(summary.taxOwed.taxPence).toBe(730_203);
		expect(summary.taxDifferencePence).toBe(51_984);
	});

	// Worked by hand: £30,000 and £8,000 take NI of (£2,500 − £1,048) × 8% = £116.16 a month in job
	// 1 and none in job 2, below £1,048. One job of £38,000 takes (£3,166.67 − £1,048) × 8% =
	// £169.4936, £169.49 a month, £2,033.88 a year. Their tax is in the table above
	it('should take less NI on two jobs than on one of the same pay', () => {
		const { jobs } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(3_000_000), monthlyJob(800_000)]
			})
		);
		expect(jobs.map(({ payslip }) => payslip.nationalInsurancePence)).toEqual([11_616, 0]);
		expect(jobs.map(({ year }) => year.nationalInsurancePence)).toEqual([139_392, 0]);
		const oneJob = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_800_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		expect([oneJob.payslip.nationalInsurancePence, oneJob.year.nationalInsurancePence]).toEqual([
			16_949, 203_388
		]);
	});

	// Worked by hand: the note needs both jobs to take NI and their earnings for NI added up to
	// pass £50,270. Job 2's £1,048.00 a month is not above the primary threshold, so it takes no NI
	// and there is no note. £1,048.08 takes £0.0064, up to £0.01, so both take NI and £39,999.96 +
	// £12,576.96 passes. Job 1's £3,333.33 a month takes £182.83, as in the test of job 1's
	// deductions beside a pension
	it.for<{
		row: string;
		salariesPence: [number, number];
		niPence: [number, number];
		hasNote: boolean;
	}>([
		{
			row: 'job 2 at £1,048.00 a month',
			salariesPence: [4_000_000, 1_257_600],
			niPence: [18_283, 0],
			hasNote: false
		},
		{
			row: 'job 2 at £1,048.08 a month',
			salariesPence: [4_000_000, 1_257_700],
			niPence: [18_283, 1],
			hasNote: true
		}
	])('should give the NI note as $hasNote with $row', ({ salariesPence, niPence, hasNote }) => {
		const { jobs, hasNationalInsuranceAboveYearlyLimit } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(salariesPence[0]), monthlyJob(salariesPence[1])]
			})
		);
		expect(jobs.map(({ payslip }) => payslip.nationalInsurancePence)).toEqual(niPence);
		expect(hasNationalInsuranceAboveYearlyLimit).toBe(hasNote);
	});

	// Worked by hand, at the NI note's limit and a penny past it, in 2026 to 2027 with both jobs paid
	// monthly. Job 1's £36,000 is £3,000.00 a month, £36,000.00 of earnings for NI, and takes
	// (£3,000 − £1,048) × 8% = £156.16. Job 2's £14,268 is £1,189.00 a month and takes (£1,189 −
	// £1,048) × 8% = £11.28, with a bonus on payday 12. A £2.00 bonus makes job 2's earnings for
	// NI £14,270.00 and the two together £50,270.00, not above the limit, so there is no note;
	// £2.01 makes them £50,270.01, so the note shows
	it.for<{ bonusPence: number; hasNote: boolean }>([
		{ bonusPence: 200, hasNote: false },
		{ bonusPence: 201, hasNote: true }
	])(
		'should give the NI note only past £50,270.00 of earnings, at a bonus of $bonusPence pence',
		({ bonusPence, hasNote }) => {
			const { jobs, hasNationalInsuranceAboveYearlyLimit } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					jobs: [
						monthlyJob(3_600_000),
						monthlyJob(1_426_800, {
							bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
						})
					]
				})
			);
			expect(jobs.map(({ payslip }) => payslip.nationalInsurancePence)).toEqual([15_616, 1128]);
			expect(hasNationalInsuranceAboveYearlyLimit).toBe(hasNote);
		}
	);

	// Job 1's £60,000 alone passes £50,270 of earnings for NI, so only the pension, which takes no
	// NI, keeps the note off
	it('should give no NI note beside a pension', () => {
		const { hasNationalInsuranceAboveYearlyLimit } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(6_000_000), monthlyJob(3_000_000, { isPensionIncome: true })]
			})
		);
		expect(hasNationalInsuranceAboveYearlyLimit).toBe(false);
	});

	// Plan 2: each job repays on its own pay against the full threshold, as if the other did not
	// exist. £30,000 and £6,000: (£2,500.00 − £2,448.75) × 9% = £4.6125, £4.00, and £500.00 is
	// below, so £4.00 × 12 = £48.00 for the year. £20,000 and £20,000: £1,666.67 a month in each is
	// below, whatever their £40,000 total. A pension as job 2 takes no loan
	it.for<{
		row: string;
		jobs: [JobInput, JobInput];
		loanPence: [number, number];
		yearLoanPence: [number, number];
	}>([
		{
			row: '£30,000 and £6,000',
			jobs: [monthlyJob(3_000_000), monthlyJob(600_000)],
			loanPence: [400, 0],
			yearLoanPence: [4800, 0]
		},
		{
			row: '£20,000 and £20,000',
			jobs: [monthlyJob(2_000_000), monthlyJob(2_000_000)],
			loanPence: [0, 0],
			yearLoanPence: [0, 0]
		},
		{
			row: '£30,000 and a pension of £10,000',
			jobs: [monthlyJob(3_000_000), monthlyJob(1_000_000, { isPensionIncome: true })],
			loanPence: [400, 0],
			yearLoanPence: [4800, 0]
		}
	])(
		"should repay each job's loan on its own pay for $row",
		({ jobs, loanPence, yearLoanPence }) => {
			const results = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					studentLoans: PLAN_2,
					jobs
				})
			);
			expect(results.jobs.map(({ payslip }) => payslip.studentLoanPence)).toEqual(loanPence);
			expect(results.jobs.map(({ year }) => year.studentLoanPence)).toEqual(yearLoanPence);
		}
	);

	// Worked by hand: job 1 £40,000 and a pension of £30,000 with Plan 2. Job 1 is the main job,
	// with taxable income £27,429.96, so the pension takes BR. The pension: £500 a month of tax, no
	// NI and no loan, take-home £24,000
	it('should tax a pension on its own code with no NI or loan', () => {
		const { jobs } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect(jobs.map(({ taxCode }) => taxCode.label)).toEqual(['1257L', 'BR']);
		expect(jobs[1].year).toMatchObject({
			incomeTaxPence: 600_000,
			nationalInsurancePence: 0,
			studentLoanPence: 0,
			takeHomePence: 2_400_000
		});
	});

	it("should leave the NI and loan lines out of a pension's results", () => {
		const { jobs } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect(jobs[1].lines.map(({ label }) => label)).toEqual([
			'Gross pay',
			'Income tax',
			'Take-home pay',
			'Taxable pay'
		]);
	});

	// Worked by hand: job 1 takes tax of £5,484, NI of £182.83 × 12 = £2,193.96 and a loan of
	// £79 × 12 = £948, so take-home pay of £31,374
	it("should work job 1's deductions beside a pension", () => {
		const { jobs } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect(jobs[0].year).toMatchObject({
			incomeTaxPence: 548_400,
			nationalInsurancePence: 219_396,
			studentLoanPence: 94_800,
			takeHomePence: 3_137_400
		});
	});

	// Worked by hand: owed on £69,999.96, £7,540 plus £19,729.96 × 40% = £7,891.984, £15,431.984,
	// down to £15,431.98, against £5,484 and £6,000 taken, so £3,947.98 underpaid
	it('should work the tax owed on a job and a pension together', () => {
		const { summary } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect([summary.taxOwed.taxPence, summary.taxDifferencePence]).toEqual([1_543_198, 394_798]);
	});

	// The yearly totals add each job's year up. With job 1 £40,000 and a pension of £30,000, as
	// above: gross £39,999.96 + £30,000.00 = £69,999.96, take-home £31,374.00 + £24,000.00 =
	// £55,374.00. Taxable pay, worked by hand: job 1 on 1257L takes £3,333.33 less a month's free
	// pay of £1,048.26, £2,285.07, × 12 = £27,420.84; the pension on BR has its whole £2,500.00, ×
	// 12 = £30,000.00; together £57,420.84
	it('should add both jobs up in the yearly totals', () => {
		const { combinedYear } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect(combinedYear).toMatchObject({
			grossPayPence: 6_999_996,
			incomeTaxPence: 1_148_400,
			nationalInsurancePence: 219_396,
			studentLoanPence: 94_800,
			takeHomePence: 5_537_400,
			taxablePayPence: 5_742_084
		});
	});

	// The same totals in one yearly column, with the lines either job shows: job 1's NI and loan
	// beside the pension's tax
	it('should lay out the yearly totals in one column with the lines either job shows', () => {
		const { combinedTable } = mustSucceed(calculateTwoJobs(JOB_AND_PENSION));
		expect(combinedTable).toEqual({
			columns: [{ period: 'yearly', kind: 'year' }],
			lines: [
				{ label: 'Gross pay', valuesPence: [6_999_996] },
				{ label: 'Income tax', valuesPence: [1_148_400] },
				{ label: 'National Insurance', valuesPence: [219_396] },
				{ label: 'Student loan', valuesPence: [94_800] },
				{ label: 'Take-home pay', valuesPence: [5_537_400] },
				{ label: 'Taxable pay', valuesPence: [5_742_084] }
			]
		});
	});

	// Worked by hand, both jobs monthly with no pension or extra payday: the codes through the
	// whole page. Each job's monthly pay × 12 is its year. A main job that reaches the allowance
	// takes all of it, and job 2 the flat-rate code of the band its first penny falls in above the
	// main job's taxable income: £50,269.92 leaves £37,699.92, inside the basic band, so BR, and
	// £50,270.04 leaves £37,700.04, so D0. £125,139.96 and £125,140.08 with £9,999.96 pass £125,140
	// together, so there is no allowance, and give job 2 D0 and D1. £110,000.04 together tapers the
	// allowance to £7,570. Job 1's £8,000.04 is cut to £8,000, which leaves £4,570 of the allowance.
	// Job 2's year, £333.33 × 12 = £3,999.96, is below that, so job 2 takes it cut to £3,999, and
	// job 1 keeps the other £8,571
	it.for<{ row: string; salariesPence: [number, number]; labels: [string, string] }>([
		{ row: '£60,000 and £20,000', salariesPence: [6_000_000, 2_000_000], labels: ['1257L', 'D0'] },
		{
			row: '£50,269.92 and £10,000',
			salariesPence: [5_026_992, 1_000_000],
			labels: ['1257L', 'BR']
		},
		{ row: '£50,270 and £10,000', salariesPence: [5_027_000, 1_000_000], labels: ['1257L', 'D0'] },
		{ row: '£125,140 and £10,000', salariesPence: [12_514_000, 1_000_000], labels: ['0T', 'D0'] },
		{
			row: '£125,140.08 and £10,000',
			salariesPence: [12_514_008, 1_000_000],
			labels: ['0T', 'D1']
		},
		{ row: '£60,000 and £50,000', salariesPence: [6_000_000, 5_000_000], labels: ['757T', 'D0'] },
		{ row: '£8,000 and £4,000', salariesPence: [800_000, 400_000], labels: ['857T', '399L'] }
	])('should build the codes for jobs of $row', ({ salariesPence, labels }) => {
		const { jobs } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(salariesPence[0]), monthlyJob(salariesPence[1])]
			})
		);
		expect(jobs.map(({ taxCode }) => taxCode.label)).toEqual(labels);
	});

	// Worked by hand: the line between a main job that reaches the allowance and one that does not,
	// with job 2 at £500.00 a month. Beside job 1 at £1,047.50 a month, on 1257L and BR, job 2
	// takes £100.00 a month, £1,200.00, the tax owed. Beside job 1 at £1,047.49 a month, on 1256T
	// and 1L, job 2 takes £1,196.00 against £1,199.97 owed, £3.97 underpaid
	it.for<{
		row: string;
		salaryPence: number;
		taxPence: [number, number];
		owedPence: number;
		differencePence: number;
	}>([
		{
			row: 'job 1 at £1,047.50 a month',
			salaryPence: 1_257_000,
			taxPence: [0, 120_000],
			owedPence: 120_000,
			differencePence: 0
		},
		{
			row: 'job 1 at £1,047.49 a month',
			salaryPence: 1_256_988,
			taxPence: [0, 119_600],
			owedPence: 119_997,
			differencePence: 397
		}
	])(
		'should work the tax owed against the tax taken with $row and job 2 at £500.00 a month',
		({ salaryPence, taxPence, owedPence, differencePence }) => {
			const { jobs, summary } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					jobs: [monthlyJob(salaryPence), monthlyJob(600_000)]
				})
			);
			expect(jobs.map(({ year }) => year.incomeTaxPence)).toEqual(taxPence);
			expect([summary.taxOwed.taxPence, summary.taxDifferencePence]).toEqual([
				owedPence,
				differencePence
			]);
		}
	);

	// The main job is the one with the higher year's pay for income tax, with its bonus, after a
	// salary sacrifice or net pay contribution and with its extra payday, and job 1 on a tie.
	// Worked by hand, in 2026 to 2027. Two jobs of £20,000 tie, so job 1 takes the allowance and
	// job 2 BR; job 1 of £7,000 and job 2 of £8,000 swap their codes. Job 2's £20,000 paid weekly
	// from Monday 6 April 2026 has 53 paydays of £20,000 ÷ 52 = £384.615, so £384.62 × 53 =
	// £20,384.86, above job 1's £1,666.67 × 12 = £20,000.04. Job 2's £19,000 is £1,583.33 × 12 =
	// £18,999.96, and a £2,000 bonus makes it £20,999.96, above £20,000.04. Job 1's £30,000 with a
	// 20% salary sacrifice leaves £2,500 − £500 = £2,000 a month, £24,000.00, below job 2's
	// £25,000, £2,083.33 × 12 = £24,999.96. Relief at source leaves pay for income tax alone: job
	// 1's £2,500 a month with £500 a month paid in gross keeps £30,000.00, above job 2's £28,000,
	// £2,333.33 × 12 = £27,999.96, though its adjusted net income, £24,000.00, is below. Each main
	// job but the one of £8,000 reaches the £12,570 allowance and leaves taxable income below
	// £37,700, so the other job takes BR
	it.for<{ row: string; jobs: [JobInput, JobInput]; labels: [string, string] }>([
		{
			row: 'two equal jobs',
			jobs: [monthlyJob(2_000_000), monthlyJob(2_000_000)],
			labels: ['1257L', 'BR']
		},
		{
			row: 'job 2 paying more',
			jobs: [monthlyJob(700_000), monthlyJob(800_000)],
			labels: ['457L', '800T']
		},
		{
			row: "job 2's extra payday",
			jobs: [
				monthlyJob(2_000_000),
				{ yearlySalaryPence: 2_000_000, payFrequency: 'weekly', paydayDate: '2026-04-06' }
			],
			labels: ['BR', '1257L']
		},
		{
			row: "job 2's bonus",
			jobs: [
				monthlyJob(2_000_000),
				monthlyJob(1_900_000, {
					bonus: { amountPence: 200_000, paydayNumber: 12, isPensionable: false }
				})
			],
			labels: ['BR', '1257L']
		},
		{
			row: "job 1's salary sacrifice",
			jobs: [
				monthlyJob(3_000_000, {
					pension: {
						type: 'salary-sacrifice',
						relief: 'salary-sacrifice',
						contribution: { kind: 'percentage', rateBp: 2000, base: 'gross-pay' }
					}
				}),
				monthlyJob(2_500_000)
			],
			labels: ['BR', '1257L']
		},
		{
			row: "job 1's relief at source",
			jobs: [
				monthlyJob(3_000_000, {
					pension: {
						type: 'personal-pension',
						relief: 'relief-at-source',
						contribution: { kind: 'fixed', amountPence: 50_000, amountPeriod: 'monthly' }
					}
				}),
				monthlyJob(2_800_000)
			],
			labels: ['1257L', 'BR']
		}
	])('should pick the main job for $row', ({ jobs, labels }) => {
		const results = mustSucceed(calculateTwoJobs({ taxYear: YEAR_2026_TO_2027, jobs }));
		expect(results.jobs.map(({ taxCode }) => taxCode.label)).toEqual(labels);
	});

	// Worked by hand: the secondary job's code turns on the main job's year of pay for income tax
	// less the allowance, which relief at source leaves alone. Job 1's £50,270 with £500 a month
	// paid gross into a personal pension keeps £4,189.17 × 12 = £50,270.04 of pay for income tax,
	// so its taxable income is £37,700.04 and job 2 takes D0. Its adjusted net income, £50,270.04
	// less £6,000.00 = £44,270.04, would leave £31,700.04 and give BR
	it("should give the secondary job its code from the main job's pay for income tax", () => {
		const { jobs } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [
					monthlyJob(5_027_000, {
						pension: {
							type: 'personal-pension',
							relief: 'relief-at-source',
							contribution: { kind: 'fixed', amountPence: 50_000, amountPeriod: 'monthly' }
						}
					}),
					monthlyJob(1_000_000)
				]
			})
		);
		expect(jobs.map(({ taxCode }) => taxCode.label)).toEqual(['1257L', 'D0']);
	});

	// A typed code takes its job's place, and the other job keeps the code built as if both were
	// blank. Jobs of £8,000 and £7,000 with 1257L typed for job 1: job 2 still takes 457L, and job
	// 1 is marked as typed by its code
	it("should keep the other job's built code beside a typed one", () => {
		const typed = must(mustSucceed(readTaxCode('1257L', [YEAR_2026_TO_2027], false)));
		const { jobs } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(800_000, { taxCode: typed }), monthlyJob(700_000)]
			})
		);
		expect(jobs.map(({ taxCode }) => taxCode)).toEqual([
			typed,
			{ kind: 'suffix', codeNumber: 457, isCumulative: true, isWelsh: false, label: '457L' }
		]);
	});

	// Worked by hand: £666.67 a month in each job less the £520.00 lower limit is £146.67 of
	// qualifying earnings, × 5% = £7.3335, so £7.33
	it('should take each pension on its own pay', () => {
		const { jobs } = mustSucceed(calculateTwoJobs(TWO_AUTOMATIC_ENROLMENTS));
		expect(jobs.map(({ payslip }) => payslip.pensionPence)).toEqual([733, 733]);
	});

	// Each job is tested alone, and £666.67 a month is below the £833 trigger, so each shows the
	// note, though both pass £10,000 together
	it('should give each job the trigger note on its own pay', () => {
		const { jobs } = mustSucceed(calculateTwoJobs(TWO_AUTOMATIC_ENROLMENTS));
		expect(jobs.map(({ automaticEnrolmentNote }) => automaticEnrolmentNote)).toEqual([
			'below-earnings-trigger',
			'below-earnings-trigger'
		]);
	});

	// Worked by hand: job 2's £500.00 a month with a bonus in month 12. £548 makes £1,048.00, not
	// above the £1,048 primary threshold, so no NI; £549 makes £1,049.00, which takes £1.00 × 8% =
	// £0.08. Job 2's other months take none
	it.for<{ bonusPence: number; nationalInsurancePence: number }>([
		{ bonusPence: 54_800, nationalInsurancePence: 0 },
		{ bonusPence: 54_900, nationalInsurancePence: 8 }
	])(
		"should take NI on job 2's bonus payday alone with a bonus of $bonusPence pence",
		({ bonusPence, nationalInsurancePence }) => {
			const { jobs } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					jobs: [
						monthlyJob(3_000_000),
						monthlyJob(600_000, {
							bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
						})
					]
				})
			);
			const bonusColumn = jobs[1].columns.findIndex(({ kind }) => kind === 'bonus-payslip');
			const payslipColumn = jobs[1].columns.findIndex(({ kind }) => kind === 'payslip');
			const nationalInsurance = jobs[1].lines.find(({ label }) => label === 'National Insurance');
			expect(nationalInsurance?.valuesPence[bonusColumn]).toBe(nationalInsurancePence);
			expect(nationalInsurance?.valuesPence[payslipColumn]).toBe(0);
			expect(jobs[1].year.nationalInsurancePence).toBe(nationalInsurancePence);
		}
	);

	// As in summariseYear's test: £24,000 with a £3,000 bonus in month 12 repays £229.00 of Plan 2
	// on £27,000.00 of earnings. Beside a job of £3,000 the earnings come to £30,000.00, not below
	// £29,385, so no refund note; a pension of £3,000 adds no earnings, so £27,000.00 is below and
	// the note shows
	it.for<{ row: string; isPensionIncome: boolean; isLoanRefundPossible: boolean }>([
		{ row: 'a second job', isPensionIncome: false, isLoanRefundPossible: false },
		{ row: 'a pension', isPensionIncome: true, isLoanRefundPossible: true }
	])(
		"should test the loan refund on both jobs' earnings, beside $row",
		({ isPensionIncome, isLoanRefundPossible }) => {
			const { summary } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					studentLoans: PLAN_2,
					jobs: [
						monthlyJob(2_400_000, {
							bonus: { amountPence: 300_000, paydayNumber: 12, isPensionable: false }
						}),
						monthlyJob(300_000, { isPensionIncome })
					]
				})
			);
			expect(summary.isLoanRefundPossible).toBe(isLoanRefundPossible);
		}
	);

	// Worked by hand: job 1 £50,270 and job 2 £10,000, each paying £500 a month gross into a
	// personal pension, so £12,000.00 of relief at source in all. Net income is £50,270.04 +
	// £9,999.96 = £60,270.00, and adjusted net income £48,270.00 keeps the full allowance: taxable
	// £47,700.00, owed £7,540.00 + £10,000.00 × 40% = £11,540.00. With both limits raised by
	// £12,000.00 the basic band reaches £49,700.00, so all £47,700.00 is at 20%, £9,540.00, and the
	// relief to claim is £2,000.00. Job 1's £6,000.00 alone would raise the band only to £43,700.00
	// and give £1,200.00
	it("should work one relief to claim on both jobs' contributions", () => {
		const pension: Pension = {
			type: 'personal-pension',
			relief: 'relief-at-source',
			contribution: { kind: 'fixed', amountPence: 50_000, amountPeriod: 'monthly' }
		};
		const { summary } = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [monthlyJob(5_027_000, { pension }), monthlyJob(1_000_000, { pension })]
			})
		);
		expect([summary.taxOwed.taxPence, summary.reliefToClaimPence]).toEqual([1_154_000, 200_000]);
	});

	// Plan 5 ticked in 2025 to 2026, before its repayments began, gives the note to a job, whose
	// loan line shows £0.00, and not to a pension, which has no loan line. In 2026 to 2027 Plan 5
	// runs, so neither has the note
	it.for<{ taxYear: TaxYear; notes: [boolean, boolean] }>([
		{ taxYear: YEAR_2025_TO_2026, notes: [true, false] },
		{ taxYear: YEAR_2026_TO_2027, notes: [false, false] }
	])(
		'should give the Plan 5 note to a job, not a pension, in a year before Plan 5: $taxYear.label',
		({ taxYear, notes }) => {
			const { jobs } = mustSucceed(
				calculateTwoJobs({
					taxYear,
					studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: false },
					jobs: [monthlyJob(3_500_000), monthlyJob(1_000_000, { isPensionIncome: true })]
				})
			);
			expect(jobs.map(({ isPlan5BeforeRepayments }) => isPlan5BeforeRepayments)).toEqual(notes);
		}
	);

	// The loans ticked run in each job that is not a pension, so the note on them needs a loan
	// ticked and a job that is not a pension
	it.for<{
		row: string;
		studentLoans?: StudentLoans;
		isPensionIncome: [boolean, boolean];
		hasNote: boolean;
	}>([
		{ row: 'no loan ticked', isPensionIncome: [false, false], hasNote: false },
		{
			row: 'a job and a pension',
			studentLoans: PLAN_2,
			isPensionIncome: [false, true],
			hasNote: true
		},
		{ row: 'two pensions', studentLoans: PLAN_2, isPensionIncome: [true, true], hasNote: false }
	])(
		'should give the loans note only when a job that is not a pension repays them: $row',
		({ studentLoans, isPensionIncome, hasNote }) => {
			const { hasLoanInEitherJob } = mustSucceed(
				calculateTwoJobs({
					taxYear: YEAR_2026_TO_2027,
					studentLoans,
					jobs: [
						monthlyJob(3_000_000, { isPensionIncome: isPensionIncome[0] }),
						monthlyJob(800_000, { isPensionIncome: isPensionIncome[1] })
					]
				})
			);
			expect(hasLoanInEitherJob).toBe(hasNote);
		}
	);

	// A message names the job it is about, for a refusal in either job's payroll year: job 2's
	// typed D2, which no year offered holds, and job 1's pay a penny over the £10,000,000.00 cap.
	// Both jobs' pay and pensions are checked before either job's code, so job 2's £2,500.00 a
	// month paid into a pension from £2,000.00 of pay comes before job 1's D2. D2 is written out,
	// since readTaxCode turns it away for the year
	const codeD2: TaxCode = {
		kind: 'flat-rate',
		bandIndex: 3,
		isCumulative: true,
		isWelsh: false,
		label: 'D2'
	};
	it.for<{ row: string; jobs: [JobInput, JobInput]; error: string }>([
		{
			row: "job 2's D2",
			jobs: [monthlyJob(3_000_000), monthlyJob(800_000, { taxCode: codeD2 })],
			error: jobMessage(2, noSuchDCodeMessage(2, false))
		},
		{
			row: "job 1's pay over the cap",
			jobs: [monthlyJob(1_000_000_001), monthlyJob(800_000)],
			error: jobMessage(1, payCapMessage('£10,000,000.00'))
		},
		{
			row: "job 2's pension over its pay, before job 1's D2",
			jobs: [
				monthlyJob(3_000_000, { taxCode: codeD2 }),
				monthlyJob(2_400_000, {
					pension: {
						type: 'personal-pension',
						relief: 'relief-at-source',
						contribution: { kind: 'fixed', amountPence: 250_000, amountPeriod: 'monthly' }
					}
				})
			],
			error: jobMessage(2, PENSION_OVER_PAY_MESSAGE)
		}
	])('should name the job in the message for $row', ({ jobs, error }) => {
		expect(calculateTwoJobs({ taxYear: YEAR_2026_TO_2027, jobs })).toEqual({
			success: false,
			error
		});
	});
});
