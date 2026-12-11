// The file a calculator offers for a spreadsheet or a data tool: the payslips behind its
// results, one row for each payday, as comma-separated values (RFC 4180). PAYSLIPS_CSV_COLUMNS
// defines its columns once, for the file and for the page's account of the file.

import type { PayFigures, Payslip } from '#lib/payroll/payroll.ts';
import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import { PENCE_PER_POUND } from '#lib/constants.ts';
import { sumPayFigures } from '#lib/payroll/payroll.ts';
import { shortTaxYearLabel } from '#lib/tax-years.ts';
import { PAY_FREQUENCIES, type PayResults } from './results.ts';

/** Holds one payroll year for the file: a tax year's results, or one job's on two jobs. */
export interface PayslipsCsvYear {
	readonly taxYear: Pick<TaxYear, 'startYear' | 'label'>;
	readonly payFrequency: PayFrequency;
	/** 1 or 2 on two jobs, as the page numbers them; left out on a page with one job */
	readonly jobNumber?: number;
	readonly results: Pick<PayResults, 'taxCode' | 'yearPayslips'>;
}

/** Describes one column of the file. */
interface PayslipsCsvColumn {
	/** As the header row writes it: lower case ASCII, with an underscore between words */
	readonly name: string;
	/** What every cell under the header holds, in the page's words */
	readonly type: 'Text' | 'Whole number' | 'Amount in pounds';
	/**
	 * One line for the page: what the cells say, and what 0.00 or each fixed value means. Text
	 * between backticks is text as the file writes it, which the page sets as code
	 */
	readonly meaning: string;
	readonly cell: (payday: PaydayRow) => string;
}

interface PaydayRow {
	readonly year: PayslipsCsvYear;
	readonly payslip: Payslip;
	/** The year's payslips added up as far as this payday, which is included */
	readonly toDate: PayFigures;
}

const LINE_END = '\r\n';

const NOTHING_TO_DATE = sumPayFigures([]);

const VALUE_LIST_FORMAT = new Intl.ListFormat('en-GB', { type: 'disjunction' });

/**
 * Lists the file's columns in the file's order. Every file has all of them, whatever the page
 * shows, so that files stack and a program never meets a missing column: a line the page leaves
 * out is 0.00 in every row. The amounts are the lines of a table of results in the table's
 * order, then three running totals as a payslip prints them.
 */
export const PAYSLIPS_CSV_COLUMNS: readonly PayslipsCsvColumn[] = [
	{
		name: 'tax_year',
		type: 'Text',
		meaning:
			'The tax year, as its first year and the end of its second: `2026-27` is 6 April 2026 to 5 April 2027.',
		// A hyphen where the page's title has a slash, as HMRC's own software interfaces write a
		// tax year, since a slash cannot go in the name of a folder made for each year
		cell: ({ year }) => shortTaxYearLabel(year.taxYear).replace('/', '-')
	},
	{
		name: 'job',
		type: 'Whole number',
		meaning: '1 or 2 on Two jobs, as the page numbers them. Always 1 on the other calculators.',
		cell: ({ year }) => String(year.jobNumber ?? 1)
	},
	{
		name: 'pay_frequency',
		type: 'Text',
		meaning: `How often the job pays: ${VALUE_LIST_FORMAT.format(PAY_FREQUENCIES.map((payFrequency) => `\`${payFrequencyValue(payFrequency)}\``))}.`,
		cell: ({ year }) => payFrequencyValue(year.payFrequency)
	},
	{
		name: 'payday_number',
		type: 'Whole number',
		meaning: 'The payday counted from the start of the tax year, from 1. An extra payday is last.',
		cell: ({ payslip }) => String(payslip.paydayNumber)
	},
	{
		name: 'tax_period',
		type: 'Whole number',
		meaning:
			'On monthly pay the tax month, 1 to 12. On other pay the tax week: 1, 2, 3 on weekly pay, 2, 4, 6 on two-weekly and 4, 8, 12 on four-weekly, up to 52. An extra payday is 53, 54 or 56.',
		cell: ({ payslip }) => String(payslip.taxPeriod)
	},
	{
		name: 'tax_code',
		type: 'Text',
		meaning: 'The tax code the payslip uses, as the page writes it, such as `1257L` or `K475 M1`.',
		cell: ({ year }) => year.results.taxCode.label
	},
	amountColumn('gross_pay', 'grossPayPence', 'Pay before anything is taken from it.'),
	amountColumn(
		'pension',
		'pensionPence',
		'Your pension contribution taken from pay. `0.00` with no pension.'
	),
	amountColumn('income_tax', 'incomeTaxPence', 'Income tax taken. A negative amount is a refund.'),
	amountColumn(
		'national_insurance',
		'nationalInsurancePence',
		'National Insurance taken. `0.00` on a pension paid through PAYE.'
	),
	amountColumn(
		'student_loan',
		'studentLoanPence',
		'The student loan repayment. `0.00` with no plan ticked.'
	),
	amountColumn(
		'postgraduate_loan',
		'postgraduateLoanPence',
		'The postgraduate loan repayment. `0.00` with its box not ticked.'
	),
	amountColumn(
		'take_home_pay',
		'takeHomePence',
		'Gross pay less the pension, income tax, National Insurance and both loans.'
	),
	amountColumn(
		'taxable_pay',
		'taxablePayPence',
		'The pay that the tax code leaves to be taxed on the payday. It is not taken from pay.'
	),
	amountColumn(
		'pension_tax_relief',
		'pensionTaxReliefPence',
		'What HMRC adds to a relief at source pension, which is not taken from pay. `0.00` on any other pension or none.'
	),
	toDateColumn('gross_pay', 'grossPayPence'),
	toDateColumn('income_tax', 'incomeTaxPence'),
	toDateColumn('take_home_pay', 'takeHomePence')
];

/**
 * Writes the payslips behind a page's results as a CSV file. The file is one table: a header
 * row, then a row for each payday in the order given, with no totals row, so that a column can
 * be sorted and summed as it stands. `PAYSLIPS_CSV_COLUMNS` gives its columns. The running
 * totals start again with each year given. Every character is ASCII, so the file needs no byte
 * order mark, which some programs would read as part of the first column's name. Each line ends
 * in CRLF, the last included.
 * @param years - The years in the file, at least one
 */
export function payslipsCsv(years: readonly PayslipsCsvYear[]): string {
	const rows = [PAYSLIPS_CSV_COLUMNS.map(({ name }) => name)];
	for (const year of years) {
		let toDate = NOTHING_TO_DATE;
		for (const payslip of year.results.yearPayslips) {
			toDate = sumPayFigures([toDate, payslip]);
			const payday = { year, payslip, toDate };
			rows.push(PAYSLIPS_CSV_COLUMNS.map(({ cell }) => cell(payday)));
		}
	}
	return rows.map((row) => row.join(',') + LINE_END).join('');
}

/**
 * Names the file `payslipsCsv` writes, in lower case with hyphens, from the page's own words and
 * the tax years in the file, such as take-home-pay-2026-to-2027.csv, or with "-and-" between two
 * years. The name holds no amount the visitor entered.
 * @param stem - What the file holds, in lower case with hyphens, such as take-home-pay
 * @param years - The years in the file, at least one
 */
export function payslipsCsvFileName(stem: string, years: readonly PayslipsCsvYear[]): string {
	const labels = new Set(years.map(({ taxYear }) => taxYear.label));
	return `${stem}-${[...labels].join(' and ').replaceAll(' ', '-')}.csv`;
}

function amountColumn(name: string, figure: keyof PayFigures, meaning: string): PayslipsCsvColumn {
	return {
		name,
		type: 'Amount in pounds',
		meaning,
		cell: ({ payslip }) => plainPounds(payslip[figure])
	};
}

function toDateColumn(amountName: string, figure: keyof PayFigures): PayslipsCsvColumn {
	return {
		name: `${amountName}_to_date`,
		type: 'Amount in pounds',
		meaning: `A running total: \`${amountName}\` added up from the first payday to this one.`,
		cell: ({ toDate }) => plainPounds(toDate[figure])
	};
}

/** Writes a pay frequency as the file does, such as four_weekly. */
function payFrequencyValue(payFrequency: PayFrequency): string {
	return payFrequency.replace('-', '_');
}

/**
 * Writes whole pence as pounds, such as 1234.50, and -12.30 for a refund. The pounds and the
 * pence are whole numbers each, so no rounding takes part.
 */
function plainPounds(pence: number): string {
	const sign = pence < 0 ? '-' : '';
	const unsignedPence = Math.abs(pence);
	const pounds = Math.floor(unsignedPence / PENCE_PER_POUND);
	const pencePart = String(unsignedPence % PENCE_PER_POUND).padStart(2, '0');
	return `${sign}${String(pounds)}.${pencePart}`;
}
