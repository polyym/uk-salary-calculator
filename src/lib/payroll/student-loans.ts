import type { PayFrequency, StudentLoanFigures, StudentLoanPlan, TaxYear } from '#lib/tax-years.ts';
import { FULL_RATE_BP, PAYDAYS_PER_YEAR, PENCE_PER_POUND } from '#lib/constants.ts';

/** Holds the loans someone repays, as ticked on the form. */
export interface StudentLoans {
	/** The undergraduate plans ticked, in any order, and none when only the postgraduate loan is */
	readonly plans: readonly StudentLoanPlan[];
	readonly hasPostgraduateLoan: boolean;
}

interface LoanRefundInput {
	/** The year's earnings for NI: every payday's added up, the extra payday's included */
	readonly yearEarningsPence: number;
	/** The loan's repayments on the year's payslips added up */
	readonly yearDeductionPence: number;
	/** The loan's figures for the year; left out when the loan does not run */
	readonly loan?: StudentLoanFigures;
}

// No Plan 3: the plan 3 loan of the Education (Student Loans) (Repayment) Regulations 2009,
// regulation 44(1)(b), is the postgraduate loan, which the page calls by that name
/** Lists the undergraduate plans with their names, in the order the page shows them. */
export const STUDENT_LOAN_PLANS: readonly { plan: StudentLoanPlan; label: string }[] = [
	{ plan: 'plan-1', label: 'Plan 1' },
	{ plan: 'plan-2', label: 'Plan 2' },
	{ plan: 'plan-4', label: 'Plan 4' },
	{ plan: 'plan-5', label: 'Plan 5' }
];

/**
 * Picks the undergraduate plan a payroll repays: of the ticked plans that have figures in the
 * tax year, the one with the lowest yearly threshold. A payroll takes one repayment for all the
 * undergraduate plans together (the opening paragraphs of HMRC's "Collection of student loans
 * from 6 April 2026"; GOV.UK's "Repaying your student loan: how much you repay"). The lowest
 * comes from the year's figures, not a fixed order: Plan 5 is the lowest in 2026 to 2027, and
 * Plan 1 in the years before.
 * @returns Undefined when no ticked plan has figures in the year, as for Plan 5 alone before
 *   2026 to 2027
 */
export function studentLoanFigures(
	plans: readonly StudentLoanPlan[],
	taxYear: Pick<TaxYear, 'studentLoanPlans'>
): StudentLoanFigures | undefined {
	return taxYear.studentLoanPlans
		.filter(({ plan }) => plans.includes(plan))
		.toSorted((first, second) => first.yearlyThresholdPence - second.yearlyThresholdPence)
		.at(0);
}

/**
 * Works out one payday's repayment of one loan, an undergraduate plan or the postgraduate loan,
 * from that payday's earnings alone, with nothing carried between paydays (section 3 of HMRC's
 * "Collection of student loans from 6 April 2026"). The payday's threshold is the yearly
 * threshold ÷ the paydays in a year, rounded down to the penny, and the earnings above it × the
 * rate are rounded down to whole pounds (Education (Student Loans) (Repayment) Regulations
 * 2009, regulation 44). The extra payday, week 53, 54 or 56, uses the same threshold: a loan's
 * pay period is the NI earnings period (regulation 46(1)), and a short last period counts as a
 * full one (Social Security (Contributions) Regulations 2001, regulation 3(2)).
 * @param earningsPence - The payday's earnings for NI, never cut to whole pounds
 * @returns Whole pounds, in pence, and 0 at or below the payday's threshold
 */
export function loanDeductionPence(
	earningsPence: number,
	loan: StudentLoanFigures,
	payFrequency: PayFrequency
): number {
	const thresholdPence = Math.floor(loan.yearlyThresholdPence / PAYDAYS_PER_YEAR[payFrequency]);
	if (earningsPence <= thresholdPence) {
		return 0;
	}
	// Pence times basis points, divided once and cut to whole pounds, never rounded to the
	// penny first: £11.11 above the threshold at 9% is 99.99p, which repays nothing
	const wholePounds = Math.floor(
		((earningsPence - thresholdPence) * loan.rateBp) / (FULL_RATE_BP * PENCE_PER_POUND)
	);
	return wholePounds * PENCE_PER_POUND;
}

/**
 * Tells whether someone can ask the Student Loans Company for a refund of one loan after the
 * tax year ends: payslips took repayments, but the year's earnings are strictly below the
 * loan's yearly threshold, as GOV.UK's "Repaying your student loan: getting a refund" words it
 * under "If your annual income was below the threshold". That page does not say how annual
 * income is counted, so the year's earnings for NI stand for it. True means a refund can be
 * asked for, not that one is due.
 * @returns False when the loan does not run or took nothing in the year
 */
export function isLoanRefundPossible({
	yearEarningsPence,
	yearDeductionPence,
	loan
}: LoanRefundInput): boolean {
	return (
		loan !== undefined && yearDeductionPence > 0 && yearEarningsPence < loan.yearlyThresholdPence
	);
}

/**
 * Tells whether Plan 5 is ticked in a tax year that has no Plan 5 figures. Plan 5 repayments
 * began on 6 April 2026 (Education (Student Loans) (Repayment) Regulations 2009, regulation
 * 15(2BA)), so an earlier year takes nothing for it.
 * @param loans - The ticked loans, or undefined when no box is ticked
 */
export function isPlan5BeforeRepayments(
	loans: StudentLoans | undefined,
	taxYear: Pick<TaxYear, 'studentLoanPlans'>
): boolean {
	return (
		loans !== undefined &&
		loans.plans.includes('plan-5') &&
		taxYear.studentLoanPlans.every(({ plan }) => plan !== 'plan-5')
	);
}
