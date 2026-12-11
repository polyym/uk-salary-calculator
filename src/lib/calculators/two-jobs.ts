import type { YearIncome } from '#lib/payroll/income-tax.ts';
import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { jobMessage } from '#lib/errors.ts';
import {
	incomeForYear,
	runPayrollYear,
	sumPayFigures,
	type PayFigures,
	type PayrollInput,
	type PayrollYear
} from '#lib/payroll/payroll.ts';
import { personalAllowanceAfterTaperPence, twoJobsTaxCodes } from '#lib/payroll/tax-code.ts';
import {
	layOutResults,
	layOutYearTotals,
	summariseYear,
	type PayResults,
	type YearSummary
} from './results.ts';

export type JobInput = Omit<PayrollInput, 'taxYear' | 'studentLoans' | 'isScottish'>;

export interface TwoJobsInput {
	readonly taxYear: TaxYear;
	/** The loans ticked, which each job that is not a pension repays on its own pay */
	readonly studentLoans?: StudentLoans;
	/** As `PayrollInput.isScottish`: one person pays income tax in one nation on both jobs */
	readonly isScottish?: boolean;
	/** Job 1, then job 2, in the order the page shows them */
	readonly jobs: readonly [JobInput, JobInput];
}

interface JobResults extends PayResults {
	/**
	 * True when Plan 5 is ticked in a year before its repayments began and the job is not a
	 * pension, so that its student loan line shows the £0.00 the note explains
	 */
	readonly isPlan5BeforeRepayments: boolean;
}

interface TwoJobs {
	/** Each job's own results, job 1 first */
	readonly jobs: readonly [JobResults, JobResults];
	/** Each figure of both jobs' years added up */
	readonly combinedYear: PayFigures;
	/** Both jobs' years added up, laid out as one yearly column with the lines either job shows */
	readonly combinedTable: Pick<PayResults, 'columns' | 'lines'>;
	/** The year as a whole, worked once on both jobs together */
	readonly summary: YearSummary;
	/** True when a loan is ticked and either job is not a pension, so that its payslips repay it */
	readonly hasLoanInEitherJob: boolean;
	/**
	 * True when both jobs take NI in the year and their earnings for NI added up are above the
	 * yearly upper earnings limit, so that NI may have passed the annual maximum
	 */
	readonly hasNationalInsuranceAboveYearlyLimit: boolean;
}

/**
 * Works out take-home pay from two jobs, or a job and a pension, each with its own payroll year,
 * code, NI thresholds, loan threshold and pension, as if the other did not exist (CWG2 2026 to
 * 2027, paragraphs 3.1.1 and 3.4.1). The employers are taken to be different and unconnected,
 * so NI is never worked on the two together. The codes come from both jobs' years before either
 * job's tax: the main job is the one with more pay for income tax, job 1 on a tie, and one
 * allowance is tapered on both jobs' adjusted net income added up (Income Tax Act 2007, section
 * 35), then shared as `twoJobsTaxCodes` shares it. A typed code takes the place of its own job's
 * code, and the other job keeps the code built as if both were blank. Loans are worked on
 * earnings for NI, which a pension paid through PAYE is not (HMRC's National Insurance Manual,
 * NIM02717), so only a job that is not a pension repays the loans ticked. The NI note's test,
 * `hasNationalInsuranceAboveYearlyLimit`, is the app's own, since no source read says how the
 * annual maximum is worked (Social Security (Contributions) Regulations 2001, regulation 21).
 * @returns A message in place of the results, the first found, named for its job: either job's
 *   pay cap or pension over its pay, then either job's D code the year's bands do not hold or
 *   pension that leaves a payslip below £0
 */
export function calculateTwoJobs({
	taxYear,
	studentLoans,
	isScottish = false,
	jobs
}: TwoJobsInput): Result<TwoJobs> {
	const inputs = jobs.map((job): PayrollInput => ({ ...job, taxYear, studentLoans, isScottish }));
	const incomes: YearIncome[] = [];
	for (const [index, input] of inputs.entries()) {
		const income = incomeForYear(input);
		if (!income.success) {
			return jobFailure(index, income);
		}
		incomes.push(income.data);
	}
	const [firstIncome, secondIncome] = incomes;
	const isSecondJobMain = secondIncome.netIncomePence > firstIncome.netIncomePence;
	const [mainIncome, secondaryIncome] = isSecondJobMain
		? [secondIncome, firstIncome]
		: [firstIncome, secondIncome];
	const codes = twoJobsTaxCodes(
		{
			mainIncomePence: mainIncome.netIncomePence,
			secondaryIncomePence: secondaryIncome.netIncomePence,
			allowancePence: personalAllowanceAfterTaperPence(
				firstIncome.adjustedNetIncomePence + secondIncome.adjustedNetIncomePence,
				taxYear
			)
		},
		taxYear,
		isScottish
	);
	const builtCodes = isSecondJobMain
		? [codes.secondary, codes.main]
		: [codes.main, codes.secondary];
	const payrolls: PayrollYear[] = [];
	for (const [index, input] of inputs.entries()) {
		const payroll = runPayrollYear({ ...input, taxCode: input.taxCode ?? builtCodes[index] });
		if (!payroll.success) {
			return jobFailure(index, payroll);
		}
		payrolls.push(payroll.data);
	}
	const [firstPayroll, secondPayroll] = payrolls;
	const combinedYear = sumPayFigures(payrolls.map(({ year }) => year));
	const summary = summariseYear(payrolls, taxYear, studentLoans, isScottish);
	const repaysLoan = ({ isPensionIncome }: PayrollInput): boolean =>
		studentLoans !== undefined && isPensionIncome !== true;
	const resultsFor = (index: number): JobResults => ({
		...layOutResults(inputs[index], payrolls[index]),
		isPlan5BeforeRepayments: summary.isPlan5BeforeRepayments && repaysLoan(inputs[index])
	});
	return {
		success: true,
		data: {
			jobs: [resultsFor(0), resultsFor(1)],
			combinedYear,
			combinedTable: layOutYearTotals(inputs, combinedYear),
			summary,
			hasLoanInEitherJob: inputs.some((input) => repaysLoan(input)),
			hasNationalInsuranceAboveYearlyLimit:
				payrolls.every(({ year }) => year.nationalInsurancePence > 0) &&
				firstPayroll.earningsForNationalInsurancePence +
					secondPayroll.earningsForNationalInsurancePence >
					taxYear.yearlyUpperEarningsLimitPence
		}
	};
}

function jobFailure(index: number, { error }: { error: string }): Result<TwoJobs> {
	return { success: false, error: jobMessage(index + 1, error) };
}
