import type { Result } from '#lib/result.ts';
import type { StudentLoanPlan, TaxYear } from '#lib/tax-years.ts';
import type { PayExampleLine } from './worked-example.ts';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { calculateTwoJobs } from '#lib/calculators/two-jobs.ts';
import { FULL_RATE_BP, PAYDAYS_PER_YEAR } from '#lib/constants.ts';
import { POSTGRADUATE_LOAN_LABEL } from '#lib/option-summaries.ts';
import { STUDENT_LOAN_PLANS, studentLoanFigures } from '#lib/payroll/student-loans.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { guideFigures, payExampleLines, worked } from './worked-example.ts';

interface LoanThreshold {
	/** The loan's name, such as "Plan 2" */
	readonly label: string;
	readonly yearlyPence: number;
	/** The threshold a monthly payroll uses */
	readonly monthlyPence: number;
}

/** Holds every figure the student loan repayments guide shows, in whole pence. */
export interface StudentLoansGuide {
	/** The rate every undergraduate plan repays at, and the postgraduate loan's */
	readonly planRateBp: number;
	readonly postgraduateRateBp: number;
	/** Each plan that repays in the year, then the postgraduate loan */
	readonly thresholds: readonly LoanThreshold[];
	/** The plan with the lowest threshold of the year */
	readonly lowestPlan: LoanThreshold;
	/** One plan on a salary, paid monthly, with each step of a month's repayment */
	readonly payslip: {
		readonly planLabel: string;
		readonly yearlySalaryPence: number;
		readonly monthlyPayPence: number;
		readonly monthlyThresholdPence: number;
		readonly aboveThresholdPence: number;
		/** The plan's rate of the pay above the threshold, cut to the penny, before the pounds */
		readonly beforeRoundingPence: number;
		readonly monthlyRepaymentPence: number;
		readonly lines: readonly PayExampleLine[];
	};
	/** The same plan with a postgraduate loan as well */
	readonly twoLoans: {
		readonly yearlySalaryPence: number;
		readonly planMonthlyPence: number;
		readonly postgraduateMonthlyPence: number;
	};
	/** A salary below the plan's threshold, with a bonus in one month */
	readonly bonus: {
		readonly yearlySalaryPence: number;
		readonly bonusPence: number;
		readonly ordinaryMonthPence: number;
		readonly bonusMonthPence: number;
		readonly yearPayPence: number;
		readonly yearlyThresholdPence: number;
	};
	/** Two jobs on the same plan, and one job that pays as much as both */
	readonly twoJobs: {
		readonly firstSalaryPence: number;
		readonly secondSalaryPence: number;
		readonly firstYearlyPence: number;
		readonly secondYearlyPence: number;
		readonly oneJobSalaryPence: number;
		readonly oneJobYearlyPence: number;
	};
	/**
	 * Plan 5 on one salary in its first year of repayments; left out when the years offered do
	 * not hold that year and the one before it
	 */
	readonly plan5Start?: {
		/** The calendar year in which the first year of repayments began, on 6 April */
		readonly startYear: number;
		readonly yearlySalaryPence: number;
		/** The year before, such as "2025 to 2026", then the first year */
		readonly yearBeforeLabel: string;
		readonly firstYearLabel: string;
		readonly monthlyPence: number;
	};
}

const EXAMPLE_PLAN: StudentLoanPlan = 'plan-2';

// The salaries divide by 12, so that twelve equal payslips add up to the salary
const PAYSLIP_SALARY_PENCE = 3_600_000;

// GOV.UK's own example in "Repaying your student loan: how much you repay": Plan 2 and a
// postgraduate loan on £30,000
const TWO_LOANS_SALARY_PENCE = 3_000_000;

// A salary below the example plan's threshold in every year offered, and a bonus that lifts one
// month above the monthly threshold while the year stays below the yearly one
const BONUS_SALARY_PENCE = 2_400_000;
const BONUS_PENCE = 200_000;
const BONUS_PAYDAY_NUMBER = 9;

const TWO_JOBS_SALARIES_PENCE = [3_000_000, 600_000] as const;

const PLAN_5_SALARY_PENCE = 3_000_000;

/**
 * Works out every figure in the student loan repayments guide for a tax year: the thresholds and
 * rates from the year's data, and each example through the take-home and two jobs calculators, on
 * monthly pay outside Scotland with the tax code the calculator builds and no pension.
 * @returns The figures, or the message of the first example that a calculator could not work out
 */
export function studentLoansGuide(taxYear: TaxYear): Result<StudentLoansGuide> {
	return guideFigures(() => {
		// A plan with no repayments in the year has no figures, as Plan 5 before 2026 to 2027
		const plans = STUDENT_LOAN_PLANS.flatMap(({ plan, label }) => {
			const figures = studentLoanFigures([plan], taxYear);
			return figures === undefined
				? []
				: { plan, ...loanThreshold(label, figures.yearlyThresholdPence) };
		});
		const thresholds = plans.map(({ label, yearlyPence, monthlyPence }) => ({
			label,
			yearlyPence,
			monthlyPence
		}));
		const examplePlan = plans.find(({ plan }) => plan === EXAMPLE_PLAN);
		if (examplePlan === undefined) {
			throw new Error('The year has no figures for the plan in the examples.');
		}
		const loans = { plans: [EXAMPLE_PLAN], hasPostgraduateLoan: false };
		const takeHomeFor = (yearlySalaryPence: number, hasPostgraduateLoan = false) =>
			worked(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear,
					studentLoans: { ...loans, hasPostgraduateLoan }
				})
			);

		const payslip = takeHomeFor(PAYSLIP_SALARY_PENCE);
		const planRateBp = taxYear.studentLoanPlans[0].rateBp;
		const aboveThresholdPence = payslip.payslip.grossPayPence - examplePlan.monthlyPence;
		const twoLoans = takeHomeFor(TWO_LOANS_SALARY_PENCE, true);
		const withBonus = worked(
			calculateTakeHome({
				yearlySalaryPence: BONUS_SALARY_PENCE,
				payFrequency: 'monthly',
				taxYear,
				studentLoans: loans,
				bonus: { amountPence: BONUS_PENCE, paydayNumber: BONUS_PAYDAY_NUMBER, isPensionable: false }
			})
		);
		const [firstSalaryPence, secondSalaryPence] = TWO_JOBS_SALARIES_PENCE;
		const twoJobs = worked(
			calculateTwoJobs({
				taxYear,
				studentLoans: loans,
				jobs: [
					{ yearlySalaryPence: firstSalaryPence, payFrequency: 'monthly' },
					{ yearlySalaryPence: secondSalaryPence, payFrequency: 'monthly' }
				]
			})
		);
		const oneJobSalaryPence = firstSalaryPence + secondSalaryPence;

		return {
			planRateBp,
			postgraduateRateBp: taxYear.postgraduateLoan.rateBp,
			thresholds: [
				...thresholds,
				loanThreshold(POSTGRADUATE_LOAN_LABEL, taxYear.postgraduateLoan.yearlyThresholdPence)
			],
			lowestPlan: thresholds.toSorted((first, second) => first.yearlyPence - second.yearlyPence)[0],
			payslip: {
				planLabel: examplePlan.label,
				yearlySalaryPence: PAYSLIP_SALARY_PENCE,
				monthlyPayPence: payslip.payslip.grossPayPence,
				monthlyThresholdPence: examplePlan.monthlyPence,
				aboveThresholdPence,
				beforeRoundingPence: Math.floor((aboveThresholdPence * planRateBp) / FULL_RATE_BP),
				monthlyRepaymentPence: payslip.payslip.studentLoanPence,
				lines: payExampleLines(payslip)
			},
			twoLoans: {
				yearlySalaryPence: TWO_LOANS_SALARY_PENCE,
				planMonthlyPence: twoLoans.payslip.studentLoanPence,
				postgraduateMonthlyPence: twoLoans.payslip.postgraduateLoanPence
			},
			bonus: {
				yearlySalaryPence: BONUS_SALARY_PENCE,
				bonusPence: BONUS_PENCE,
				ordinaryMonthPence: withBonus.payslip.studentLoanPence,
				bonusMonthPence: withBonus.yearPayslips[BONUS_PAYDAY_NUMBER - 1].studentLoanPence,
				yearPayPence: withBonus.year.grossPayPence,
				yearlyThresholdPence: examplePlan.yearlyPence
			},
			twoJobs: {
				firstSalaryPence,
				secondSalaryPence,
				firstYearlyPence: twoJobs.jobs[0].year.studentLoanPence,
				secondYearlyPence: twoJobs.jobs[1].year.studentLoanPence,
				oneJobSalaryPence,
				oneJobYearlyPence: takeHomeFor(oneJobSalaryPence).year.studentLoanPence
			},
			plan5Start: plan5Start()
		};
	});
}

function loanThreshold(label: string, yearlyPence: number): LoanThreshold {
	return {
		label,
		yearlyPence,
		// As a payroll works a pay period's threshold out: the yearly one shared over the paydays
		// and cut down to the penny (section 3 of HMRC's "Collection of student loans from 6 April
		// 2026")
		monthlyPence: Math.floor(yearlyPence / PAYDAYS_PER_YEAR.monthly)
	};
}

// Plan 5 on one salary in the earliest year offered that has figures for it, when the year
// before is offered too and has none: the year its repayments began
function plan5Start(): StudentLoansGuide['plan5Start'] {
	const hasPlan5 = (taxYear: TaxYear): boolean =>
		studentLoanFigures(['plan-5'], taxYear) !== undefined;
	const firstYear = TAX_YEARS.findLast((taxYear) => hasPlan5(taxYear));
	const yearBefore = TAX_YEARS.find(({ startYear }) => startYear + 1 === firstYear?.startYear);
	if (firstYear === undefined || yearBefore === undefined || hasPlan5(yearBefore)) {
		return undefined;
	}
	const { payslip } = worked(
		calculateTakeHome({
			yearlySalaryPence: PLAN_5_SALARY_PENCE,
			payFrequency: 'monthly',
			taxYear: firstYear,
			studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: false }
		})
	);
	return {
		startYear: firstYear.startYear,
		yearlySalaryPence: PLAN_5_SALARY_PENCE,
		yearBeforeLabel: yearBefore.label,
		firstYearLabel: firstYear.label,
		monthlyPence: payslip.studentLoanPence
	};
}
