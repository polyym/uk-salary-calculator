import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import { describe, expect, it } from 'vitest';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { calculateTwoJobs } from '#lib/calculators/two-jobs.ts';
import { loanDeductionPence } from '#lib/payroll/student-loans.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { studentLoansGuide } from './student-loans-guide.ts';

// A published year whose figures stay as they are, for the examples worked by hand
const TAX_YEAR = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));

// The least pay above a threshold that repays £1 at 9%: 11.12 × 9% = £1.0008
const PAY_ABOVE_THAT_REPAYS_A_POUND_PENCE = 1112;

describe('studentLoansGuide', () => {
	it.for(TAX_YEARS)('should take its thresholds and rates from the data of $label', (taxYear) => {
		const guide = mustSucceed(studentLoansGuide(taxYear));
		expect(guide.planRateBp).toBe(taxYear.studentLoanPlans[0].rateBp);
		expect(guide.postgraduateRateBp).toBe(taxYear.postgraduateLoan.rateBp);
		expect(new Set(guide.thresholds.map(({ yearlyPence }) => yearlyPence))).toEqual(
			new Set(
				[...taxYear.studentLoanPlans, taxYear.postgraduateLoan].map(
					({ yearlyThresholdPence }) => yearlyThresholdPence
				)
			)
		);
		expect(guide.thresholds).toHaveLength(taxYear.studentLoanPlans.length + 1);
		expect(guide.lowestPlan.yearlyPence).toBe(
			Math.min(...taxYear.studentLoanPlans.map(({ yearlyThresholdPence }) => yearlyThresholdPence))
		);
		// A payroll repays nothing on a month's pay at the guide's monthly threshold, and £1 on
		// the least pay above it that 9% makes a pound of
		for (const loan of taxYear.studentLoanPlans) {
			const { monthlyPence } = must(
				guide.thresholds.find(({ yearlyPence }) => yearlyPence === loan.yearlyThresholdPence)
			);
			expect(loanDeductionPence(monthlyPence, loan, 'monthly')).toBe(0);
			expect(
				loanDeductionPence(monthlyPence + PAY_ABOVE_THAT_REPAYS_A_POUND_PENCE, loan, 'monthly')
			).toBe(100);
		}
		// The guide's wording relies on these: the salary with the bonus repays nothing in an
		// ordinary month and stays below the yearly threshold with the bonus, and the second of
		// the two jobs repays nothing
		expect(guide.bonus.ordinaryMonthPence).toBe(0);
		expect(guide.bonus.bonusMonthPence).toBeGreaterThan(0);
		expect(guide.bonus.yearPayPence).toBeLessThan(guide.bonus.yearlyThresholdPence);
		expect(guide.twoJobs.secondYearlyPence).toBe(0);
	});

	it('should give the figures the calculators give for the same inputs', () => {
		const guide = mustSucceed(studentLoansGuide(TAX_YEAR));
		const studentLoans: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: false };
		const withBonus = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 2_400_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEAR,
				studentLoans,
				bonus: { amountPence: 200_000, paydayNumber: 9, isPensionable: false }
			})
		);
		expect(guide.bonus.bonusMonthPence).toBe(withBonus.year.studentLoanPence);
		expect(withBonus.isLoanRefundPossible).toBe(true);
		const twoJobs = mustSucceed(
			calculateTwoJobs({
				taxYear: TAX_YEAR,
				studentLoans,
				jobs: [
					{ yearlySalaryPence: 3_000_000, payFrequency: 'monthly' },
					{ yearlySalaryPence: 600_000, payFrequency: 'monthly' }
				]
			})
		);
		expect(guide.twoJobs.firstYearlyPence).toBe(twoJobs.jobs[0].year.studentLoanPence);
		expect(guide.twoJobs.secondYearlyPence).toBe(twoJobs.jobs[1].year.studentLoanPence);
	});

	// GOV.UK's "Rates and thresholds for employers 2026 to 2027", read 14 December 2026, gives
	// each threshold for a year and for a month: the year ÷ 12, cut down to the penny, so that
	// 26,900 ÷ 12 = 2,241.666… is £2,241.66 and 25,000 ÷ 12 = 2,083.333… is £2,083.33
	it('should give each loan’s yearly and monthly threshold as HMRC publishes them', () => {
		const guide = mustSucceed(studentLoansGuide(TAX_YEAR));
		expect(guide.thresholds).toEqual([
			{ label: 'Plan 1', yearlyPence: 2_690_000, monthlyPence: 224_166 },
			{ label: 'Plan 2', yearlyPence: 2_938_500, monthlyPence: 244_875 },
			{ label: 'Plan 4', yearlyPence: 3_379_500, monthlyPence: 281_625 },
			{ label: 'Plan 5', yearlyPence: 2_500_000, monthlyPence: 208_333 },
			{ label: 'Postgraduate loan', yearlyPence: 2_100_000, monthlyPence: 175_000 }
		]);
		expect(guide.lowestPlan.label).toBe('Plan 5');
	});

	// Plan 2 on £36,000: a month's pay is £3,000.00 and the monthly threshold £2,448.75, so
	// 551.25 × 9% = 49.6125, cut to the penny £49.61 and to the pound £49
	it('should show each step of a month’s repayment', () => {
		expect(mustSucceed(studentLoansGuide(TAX_YEAR)).payslip).toMatchObject({
			planLabel: 'Plan 2',
			yearlySalaryPence: 3_600_000,
			monthlyPayPence: 300_000,
			monthlyThresholdPence: 244_875,
			aboveThresholdPence: 55_125,
			beforeRoundingPence: 4961,
			monthlyRepaymentPence: 4900
		});
	});

	// GOV.UK's example in "Repaying your student loan: how much you repay": Plan 2 and a
	// postgraduate loan on £30,000, which is £2,500 a month. Postgraduate: (2,500 − 1,750) × 6% =
	// £45. Plan 2: (2,500 − 2,448.75) × 9% = 4.6125, cut to £4
	it('should repay a plan and a postgraduate loan side by side', () => {
		expect(mustSucceed(studentLoansGuide(TAX_YEAR)).twoLoans).toEqual({
			yearlySalaryPence: 3_000_000,
			planMonthlyPence: 400,
			postgraduateMonthlyPence: 4500
		});
	});

	// Plan 2 on £24,000 with a bonus of £2,000 in one month. An ordinary month pays £2,000, below
	// the monthly threshold of £2,448.75. The bonus month pays £4,000: (4,000 − 2,448.75) × 9% =
	// 139.6125, cut to £139. The year's pay, £26,000, is below the yearly threshold of £29,385
	it('should repay on a bonus though the year is below the threshold', () => {
		expect(mustSucceed(studentLoansGuide(TAX_YEAR)).bonus).toEqual({
			yearlySalaryPence: 2_400_000,
			bonusPence: 200_000,
			ordinaryMonthPence: 0,
			bonusMonthPence: 13_900,
			yearPayPence: 2_600_000,
			yearlyThresholdPence: 2_938_500
		});
	});

	// Plan 2 on jobs of £30,000 and £6,000. The first repays £4 a month, as above, £48 a year.
	// The second pays £500 a month, below the threshold. One job of £36,000 repays £588, as above
	it('should repay on each of two jobs alone', () => {
		expect(mustSucceed(studentLoansGuide(TAX_YEAR)).twoJobs).toEqual({
			firstSalaryPence: 3_000_000,
			secondSalaryPence: 600_000,
			firstYearlyPence: 4800,
			secondYearlyPence: 0,
			oneJobSalaryPence: 3_600_000,
			oneJobYearlyPence: 58_800
		});
	});

	// Plan 5 on £30,000 in 2026 to 2027, its first year: (2,500 − 2,083.33) × 9% = 37.5003, cut
	// to £37. The example is for that year whichever year the guide is for
	it('should show Plan 5 in its first year of repayments', () => {
		const earliestTaxYear = must(TAX_YEARS.at(-1));
		expect(mustSucceed(studentLoansGuide(earliestTaxYear)).plan5Start).toEqual({
			startYear: 2026,
			yearlySalaryPence: 3_000_000,
			yearBeforeLabel: '2025 to 2026',
			firstYearLabel: '2026 to 2027',
			monthlyPence: 3700
		});
	});
});
