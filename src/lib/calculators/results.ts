// The take-home results: the calculation for a salary, and how any payroll year is laid out for
// the pages, as the columns and lines of its table and a summary of the tax year.

import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import type { Result } from '#lib/result.ts';
import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import { DAYS_WORKED_PER_WEEK, PAYDAYS_PER_YEAR } from '#lib/constants.ts';
import { averagePerPeriodPence } from '#lib/money.ts';
import { taxOwedForYear, type TaxOwed } from '#lib/payroll/income-tax.ts';
import {
	runPayrollYear,
	sumPayFigures,
	type PayFigures,
	type PayrollInput,
	type PayrollYear,
	type Payslip
} from '#lib/payroll/payroll.ts';
import {
	automaticEnrolmentNote,
	reliefToClaimPence,
	type AutomaticEnrolmentNote
} from '#lib/payroll/pension.ts';
import {
	isLoanRefundPossible,
	isPlan5BeforeRepayments,
	studentLoanFigures
} from '#lib/payroll/student-loans.ts';
import { basicRateBandIndex, isOnScottishBands, type TaxCode } from '#lib/payroll/tax-code.ts';
import { incomeTaxBands } from '#lib/tax-years.ts';

export interface ResultsColumn {
	/** The period the column covers, 'daily' being one working day */
	readonly period: 'yearly' | PayFrequency | 'daily';
	/**
	 * What its figures are: the year's payslips added up, the payslip most paydays show, the
	 * payslip the bonus is paid with, the extra payslip, an average that need not add back to
	 * the year, or the change from one tax year's yearly figures to another's
	 */
	readonly kind: 'year' | 'payslip' | 'bonus-payslip' | 'extra-payslip' | 'average' | 'change';
	/** The tax year as `TaxYear.label` writes it, on a yearly column that compares two years */
	readonly taxYearLabel?: string;
	/** The extra payday's date as YYYY-MM-DD, on the extra payslip and a bonus paid with it */
	readonly date?: string;
	/** As `Payslip.paydayNumber`, on the bonus payslip only */
	readonly paydayNumber?: number;
	/**
	 * The payday's tax week or month, as `Payslip.taxPeriod`, on the bonus payslip and the
	 * extra payslip only
	 */
	readonly taxPeriod?: number;
}

export interface ResultsLine {
	readonly label: string;
	/** One value for each column, in column order */
	readonly valuesPence: readonly number[];
}

/** Holds what one payroll year shows. */
export interface PayResults {
	/**
	 * The code every payslip uses: the code passed in (typed, or built for two jobs), or one built
	 * once from the year's pay
	 */
	readonly taxCode: TaxCode;
	/**
	 * Yearly, monthly, four-weekly, two-weekly, weekly and daily. Straight after the pay
	 * frequency's column come the bonus payslip, when there is a bonus, and the extra payslip,
	 * when the year has one and the bonus is not paid with it
	 */
	readonly columns: readonly ResultsColumn[];
	/**
	 * Gross pay, the pension when chosen, income tax, National Insurance, the student loan and
	 * the postgraduate loan when ticked, take-home pay, taxable pay, and HMRC's part under
	 * relief at source, in that order
	 */
	readonly lines: readonly ResultsLine[];
	/**
	 * The payslip most ordinary paydays show, leaving the bonus payday out, and the earliest of
	 * them on a tie
	 */
	readonly payslip: Payslip;
	/** Every payslip of the year in payday order, the extra one last */
	readonly yearPayslips: readonly Payslip[];
	/** Each figure summed over every payslip, the extra one included */
	readonly year: PayFigures;
	/** The tax weeks or months where the overriding limit held tax back, in order */
	readonly taxHeldBackOn: readonly number[];
	/** For the automatic enrolment type of pension only, and 'none' otherwise */
	readonly automaticEnrolmentNote: AutomaticEnrolmentNote;
	/**
	 * True for a bonus on an ordinary payday before the last under a cumulative code that
	 * taxes pay on bands, so that later paydays can take less tax for a while
	 */
	readonly hasEarlyBonus: boolean;
	/**
	 * True when a Scottish taxpayer's payslips take tax on the rest-of-UK bands, as they do on the
	 * standard emergency code, which has no S
	 */
	readonly isScottishOnRestOfUkBands: boolean;
}

/** Holds what the year as a whole shows, for one job or two. */
export interface YearSummary {
	/**
	 * The income tax owed for the year on the year's net income, with the allowance after the
	 * taper on adjusted net income, which no payslip takes; both jobs' added up on two jobs
	 */
	readonly taxOwed: TaxOwed;
	/**
	 * The tax owed for the year less the tax on every payslip of the year, in each job: more
	 * than 0 when the payslips take too little, less than 0 when they take too much
	 */
	readonly taxDifferencePence: number;
	/** The relief at source above the basic rate to claim from HMRC, and 0 when there is none */
	readonly reliefToClaimPence: number;
	/**
	 * True when payslips took a loan's repayments though the year's earnings for NI, both jobs'
	 * added up on two jobs, are below that loan's yearly threshold, so a refund can be asked for
	 * after the year ends
	 */
	readonly isLoanRefundPossible: boolean;
	/** True when Plan 5 is ticked in a year before its repayments began */
	readonly isPlan5BeforeRepayments: boolean;
}

/** Holds the finished take-home results for one salary, pay frequency and tax year. */
export interface TakeHome extends PayResults, YearSummary {}

export const PERIOD_NAMES: Readonly<Record<ResultsColumn['period'], string>> = {
	yearly: 'Yearly',
	monthly: 'Monthly',
	'four-weekly': 'Four-weekly',
	'two-weekly': 'Two-weekly',
	weekly: 'Weekly',
	daily: 'Daily'
};

/** Names the line a table of results is read for, which the page marks out. */
export const TAKE_HOME_LABEL = 'Take-home pay';

/**
 * Lists the pay frequencies in the order the page shows them: in its form, and in the
 * columns between the yearly and the daily.
 */
export const PAY_FREQUENCIES: readonly PayFrequency[] = [
	'monthly',
	'four-weekly',
	'two-weekly',
	'weekly'
];

// Gross pay, what is taken from it, take-home pay, then the figures nothing is taken for: the
// app's own order, so that each column reads down from gross pay to take-home pay. A loan's
// line shows whenever one of its boxes is ticked, even when it takes nothing, so that Plan 5
// ticked in a year before its repayments shows the £0.00 that its note explains. A pension
// paid through PAYE takes no NI and no loan, so it shows neither line
export const RESULTS_LINES: readonly {
	readonly label: string;
	readonly figure: keyof PayFigures;
	/** A line without it always shows */
	readonly isShownFor?: (input: PayrollInput) => boolean;
}[] = [
	{ label: 'Gross pay', figure: 'grossPayPence' },
	{
		label: 'Pension',
		figure: 'pensionPence',
		isShownFor: ({ pension }) => pension !== undefined
	},
	{ label: 'Income tax', figure: 'incomeTaxPence' },
	{
		label: 'National Insurance',
		figure: 'nationalInsurancePence',
		isShownFor: ({ isPensionIncome }) => isPensionIncome !== true
	},
	{
		label: 'Student loan',
		figure: 'studentLoanPence',
		isShownFor: ({ studentLoans, isPensionIncome }) =>
			studentLoans !== undefined && studentLoans.plans.length > 0 && isPensionIncome !== true
	},
	{
		label: 'Postgraduate loan',
		figure: 'postgraduateLoanPence',
		isShownFor: ({ studentLoans, isPensionIncome }) =>
			studentLoans?.hasPostgraduateLoan === true && isPensionIncome !== true
	},
	{ label: TAKE_HOME_LABEL, figure: 'takeHomePence' },
	{ label: 'Taxable pay', figure: 'taxablePayPence' },
	{
		label: 'Tax relief added to your pension',
		figure: 'pensionTaxReliefPence',
		isShownFor: ({ pension }) => pension?.relief === 'relief-at-source'
	}
];

/**
 * Works out the take-home results for a salary.
 * @returns The results, or the payroll year's message: for a salary, overtime and bonus over
 *   `MAX_GROSS_PENCE`, a D code the year's bands do not hold, or a pension the pay cannot take
 */
export function calculateTakeHome(input: PayrollInput): Result<TakeHome> {
	const payroll = runPayrollYear(input);
	if (!payroll.success) {
		return payroll;
	}
	return {
		success: true,
		data: {
			...layOutResults(input, payroll.data),
			...summariseYear([payroll.data], input.taxYear, input.studentLoans, input.isScottish === true)
		}
	};
}

/**
 * Sums up a tax year of one job, or of two jobs together. The tax owed for the year is worked
 * once on the payrolls' net income and adjusted net income added up, with one allowance and one
 * set of bands, and never reads a tax code (Income Tax Act 2007, sections 23 and 35). The relief
 * at source to claim above the basic rate is worked on every payroll's gross contributions added
 * up. Each loan is tested for a refund on the year's earnings for NI added up, to which a
 * pension adds nothing (GOV.UK's "Repaying your student loan: getting a refund", under "If your
 * annual income was below the threshold"), and Plan 5 for a year before its repayments began.
 * @param studentLoans - The loans ticked, which every payroll that is not a pension repays; left
 *   out when none is
 * @param isScottish - True to work the tax owed and the relief to claim on the Scottish bands,
 *   whichever bands the payrolls' codes put their payslips on
 * @returns Whole pence in every amount
 */
export function summariseYear(
	payrolls: readonly PayrollYear[],
	taxYear: TaxYear,
	studentLoans: StudentLoans | undefined,
	isScottish: boolean
): YearSummary {
	let netIncomePence = 0;
	let adjustedNetIncomePence = 0;
	let earningsForNationalInsurancePence = 0;
	let reliefAtSourceContributionsPence = 0;
	for (const payroll of payrolls) {
		netIncomePence += payroll.income.netIncomePence;
		adjustedNetIncomePence += payroll.income.adjustedNetIncomePence;
		earningsForNationalInsurancePence += payroll.earningsForNationalInsurancePence;
		reliefAtSourceContributionsPence += payroll.reliefAtSourceContributionsPence;
	}
	const year = sumPayFigures(payrolls.map((payroll) => payroll.year));
	const taxOwed = taxOwedForYear({ netIncomePence, adjustedNetIncomePence }, taxYear, isScottish);
	const studentLoan =
		studentLoans === undefined ? undefined : studentLoanFigures(studentLoans.plans, taxYear);
	return {
		taxOwed,
		taxDifferencePence: taxOwed.taxPence - year.incomeTaxPence,
		reliefToClaimPence: reliefToClaimPence({
			taxableIncomePence: taxOwed.taxableIncomePence,
			reliefAtSourceContributionsPence,
			bands: incomeTaxBands(taxYear, isScottish),
			basicRateBandIndex: basicRateBandIndex(isScottish)
		}),
		isLoanRefundPossible:
			isLoanRefundPossible({
				yearEarningsPence: earningsForNationalInsurancePence,
				yearDeductionPence: year.studentLoanPence,
				loan: studentLoan
			}) ||
			isLoanRefundPossible({
				yearEarningsPence: earningsForNationalInsurancePence,
				yearDeductionPence: year.postgraduateLoanPence,
				loan: studentLoans?.hasPostgraduateLoan === true ? taxYear.postgraduateLoan : undefined
			}),
		isPlan5BeforeRepayments: isPlan5BeforeRepayments(studentLoans, taxYear)
	};
}

/**
 * Lays out two jobs' yearly figures added up, as one yearly column. A line shows when either
 * job's input asks for it, as in that job's own results, so a pension beside a job still shows
 * the job's NI.
 * @param year - Both jobs' years added up, as `sumPayFigures` gives them
 * @returns Whole pence in every amount
 */
export function layOutYearTotals(
	inputs: readonly PayrollInput[],
	year: PayFigures
): Pick<PayResults, 'columns' | 'lines'> {
	return {
		columns: [{ period: 'yearly', kind: 'year' }],
		lines: layOutLines(inputs, [year])
	};
}

/**
 * Lays out a payroll year in the columns `PayResults` describes. The yearly column adds up
 * every payslip, the extra one included. The choice of the pay frequency's payslip leaves the
 * bonus payday out, so that it cannot win. The bonus payslip and, unless the bonus is paid
 * with it, the extra payslip get columns of their own: the app's own layout, so that a normal
 * payday and the bonus payday each show. The other monthly, four-weekly, two-weekly and weekly
 * columns are averages: each yearly figure ÷ 12, 13, 26 or 52, rounded on its own, so they
 * carry a share of any bonus. The daily column is a week's figures ÷ the days worked in a
 * week, rounded once: the payslip on weekly pay, and on other pay the yearly figure ÷ 52 weeks
 * in the same division. The automatic enrolment note looks at the highest gross pay of any
 * payslip, the extra one included. Under a cumulative code that taxes pay on bands, a bonus
 * before the last ordinary payday can take pay to date past the bands for that payday, so that
 * later paydays take less tax while the bands catch up (HMRC's Specification for PAYE Tax
 * Table Routines v24.0, definition 9 and paragraph 4.5.1); a flat-rate code has no bands to
 * catch up, and a bonus on the extra payday is taxed alone.
 * @returns Whole pence in every amount. An average column can be 1p from adding up, 2p with a
 *   pension or loans, or 3p with a pension and both loans, since each of its lines is rounded
 *   on its own
 */
export function layOutResults(
	input: PayrollInput,
	{ taxCode, payslips, extraPayslip, year }: PayrollYear
): PayResults {
	const { payFrequency, pension, taxYear, bonus } = input;
	const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
	const payslip = mostCommonPayslip(
		payslips.filter(({ paydayNumber }) => paydayNumber !== bonus?.paydayNumber)
	);
	const bonusPayslip =
		bonus === undefined
			? undefined
			: everyPayslip.find(({ paydayNumber }) => paydayNumber === bonus.paydayNumber);
	const columnFigures: { readonly column: ResultsColumn; readonly figures: PayFigures }[] = [
		{ column: { period: 'yearly', kind: 'year' }, figures: year }
	];
	for (const period of PAY_FREQUENCIES) {
		if (period === payFrequency) {
			columnFigures.push({ column: { period, kind: 'payslip' }, figures: payslip });
			if (bonusPayslip !== undefined) {
				const { paydayNumber, taxPeriod } = bonusPayslip;
				columnFigures.push({
					column: {
						period,
						kind: 'bonus-payslip',
						date: bonusPayslip === extraPayslip ? extraPayslip.date : undefined,
						paydayNumber,
						taxPeriod
					},
					figures: bonusPayslip
				});
			}
			if (extraPayslip !== undefined && extraPayslip !== bonusPayslip) {
				const { date, taxPeriod } = extraPayslip;
				columnFigures.push({
					column: { period, kind: 'extra-payslip', date, taxPeriod },
					figures: extraPayslip
				});
			}
		} else {
			columnFigures.push({
				column: { period, kind: 'average' },
				figures: averageFigures(year, PAYDAYS_PER_YEAR[period])
			});
		}
	}
	columnFigures.push({
		column: { period: 'daily', kind: 'average' },
		figures:
			payFrequency === 'weekly'
				? averageFigures(payslip, DAYS_WORKED_PER_WEEK)
				: averageFigures(year, PAYDAYS_PER_YEAR.weekly * DAYS_WORKED_PER_WEEK)
	});
	return {
		taxCode,
		columns: columnFigures.map(({ column }) => column),
		lines: layOutLines(
			[input],
			columnFigures.map(({ figures }) => figures)
		),
		payslip,
		yearPayslips: everyPayslip,
		year,
		taxHeldBackOn: everyPayslip
			.filter(({ isTaxHeldBack }) => isTaxHeldBack)
			.map(({ taxPeriod }) => taxPeriod),
		automaticEnrolmentNote:
			pension?.type === 'automatic-enrolment'
				? automaticEnrolmentNote(
						Math.max(...everyPayslip.map(({ grossPayPence }) => grossPayPence)),
						taxYear.pensionThresholds[payFrequency]
					)
				: 'none',
		hasEarlyBonus:
			bonus !== undefined &&
			bonus.paydayNumber < payslips.length &&
			taxCode.isCumulative &&
			(taxCode.kind === 'suffix' || taxCode.kind === 'k'),
		// With Scotland chosen only NT and the standard emergency code have no S, and NT charges no
		// band
		isScottishOnRestOfUkBands:
			input.isScottish === true && taxCode.kind !== 'no-tax' && !isOnScottishBands(taxCode)
	};
}

function layOutLines(
	inputs: readonly PayrollInput[],
	columnFigures: readonly PayFigures[]
): ResultsLine[] {
	return RESULTS_LINES.filter(
		({ isShownFor }) => isShownFor === undefined || inputs.some((input) => isShownFor(input))
	).map(({ label, figure }) => ({
		label,
		valuesPence: columnFigures.map((figures) => figures[figure])
	}));
}

function mostCommonPayslip(payslips: readonly Payslip[]): Payslip {
	const counts = payslips.map(
		(payslip) =>
			payslips.filter((other) =>
				RESULTS_LINES.every(({ figure }) => other[figure] === payslip[figure])
			).length
	);
	// indexOf finds the first payslip with the highest count, so the earliest wins a tie
	return payslips[counts.indexOf(Math.max(...counts))];
}

function averageFigures(figures: PayFigures, periods: number): PayFigures {
	return {
		grossPayPence: averagePerPeriodPence(figures.grossPayPence, periods),
		pensionPence: averagePerPeriodPence(figures.pensionPence, periods),
		incomeTaxPence: averagePerPeriodPence(figures.incomeTaxPence, periods),
		nationalInsurancePence: averagePerPeriodPence(figures.nationalInsurancePence, periods),
		studentLoanPence: averagePerPeriodPence(figures.studentLoanPence, periods),
		postgraduateLoanPence: averagePerPeriodPence(figures.postgraduateLoanPence, periods),
		takeHomePence: averagePerPeriodPence(figures.takeHomePence, periods),
		taxablePayPence: averagePerPeriodPence(figures.taxablePayPence, periods),
		pensionTaxReliefPence: averagePerPeriodPence(figures.pensionTaxReliefPence, periods)
	};
}
