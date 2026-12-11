import type { PayrollInput, Payslip } from '#lib/payroll/payroll.ts';
import type { PayFrequency } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import { MONTHS_PER_YEAR, PENCE_PER_POUND } from '#lib/constants.ts';
import { flatRateCodes, readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { calculateHourlyPay } from './hourly.ts';
import {
	PAYSLIPS_CSV_COLUMNS,
	payslipsCsv,
	payslipsCsvFileName,
	type PayslipsCsvYear
} from './payslips-csv.ts';
import { findRequiredSalary } from './required-salary.ts';
import { calculateTakeHome, PAY_FREQUENCIES, RESULTS_LINES, type TakeHome } from './results.ts';
import { calculateTwoJobs } from './two-jobs.ts';
import { compareYears } from './year-comparison.ts';

// The year's own figures, since these tests check the file against the results it is written
// from and never against an amount worked by hand
const YEAR_2026_TO_2027 = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));
const YEAR_2025_TO_2026 = must(TAX_YEARS.find(({ startYear }) => startYear === 2025));

// A Monday on which the 2026 to 2027 tax year starts, so that weekly, two-weekly and
// four-weekly pay from it each reach an extra payday on 5 April 2027
const PAYDAY_WITH_EXTRA = '2026-04-06';

// The header row, written out: a program that reads the file relies on these names and this
// order, so a change to either must be made here on purpose
const HEADER = [
	'tax_year',
	'job',
	'pay_frequency',
	'payday_number',
	'tax_period',
	'tax_code',
	'gross_pay',
	'pension',
	'income_tax',
	'national_insurance',
	'student_loan',
	'postgraduate_loan',
	'take_home_pay',
	'taxable_pay',
	'pension_tax_relief',
	'gross_pay_to_date',
	'income_tax_to_date',
	'take_home_pay_to_date'
];

// The columns that hold the lines of a table of results, in the table's order
const LINE_COLUMNS = HEADER.slice(HEADER.indexOf('gross_pay'), HEADER.indexOf('gross_pay_to_date'));

const TO_DATE_SUFFIX = '_to_date';

const PAY_FREQUENCY_VALUES = ['monthly', 'four_weekly', 'two_weekly', 'weekly'];

// Matches a name in lower case snake_case: a letter, then letters, digits and single underscores
const COLUMN_NAME_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/;

// Matches an amount as the file writes it: pounds, a point and two digits, with a minus sign
// for less than nothing
const AMOUNT_PATTERN = /^-?\d+\.\d{2}$/;

// Matches a whole number with no sign and no leading zero
const WHOLE_NUMBER_PATTERN = /^[1-9]\d*$/;

// Matches a tax year as the file writes it, with the last two digits of its second year apart
const TAX_YEAR_PATTERN = /^\d{4}-(?<endYear>\d{2})$/;

// Matches a tax code's label: capitals and digits, then a space and W1, M1 or X when the code
// is not cumulative
const TAX_CODE_PATTERN = /^[A-Z0-9]+(?: (?:W1|M1|X))?$/;

// Matches text in printable ASCII alone, with the line ends the file uses
const ASCII_PATTERN = /^[ -~\r\n]*$/;

const TAX_CODE: TaxCode = {
	kind: 'suffix',
	codeNumber: 1257,
	isCumulative: true,
	isWelsh: false,
	label: '1257L'
};

const EVERY_OPTION: Partial<PayrollInput> = {
	studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
	pension: {
		type: 'personal-pension',
		relief: 'relief-at-source',
		contribution: { kind: 'percentage', rateBp: 500, base: 'gross-pay' }
	},
	bonus: { amountPence: 500_000, paydayNumber: 3, isPensionable: false },
	overtime: { kind: 'lump-sum', amountPence: 10_000, amountPeriod: 'monthly', isPensionable: false }
};

function payslip(paydayNumber: number, figures: Partial<Payslip>): Payslip {
	return {
		grossPayPence: 0,
		pensionPence: 0,
		incomeTaxPence: 0,
		nationalInsurancePence: 0,
		studentLoanPence: 0,
		postgraduateLoanPence: 0,
		takeHomePence: 0,
		taxablePayPence: 0,
		pensionTaxReliefPence: 0,
		paydayNumber,
		taxPeriod: paydayNumber,
		isTaxHeldBack: false,
		...figures
	};
}

function yearFor(
	input: Partial<PayrollInput> = {}
): PayslipsCsvYear & { readonly results: TakeHome } {
	const whole: PayrollInput = {
		yearlySalaryPence: 3_500_000,
		payFrequency: 'monthly',
		taxYear: YEAR_2026_TO_2027,
		...input
	};
	return {
		taxYear: whole.taxYear,
		payFrequency: whole.payFrequency,
		results: mustSucceed(calculateTakeHome(whole))
	};
}

/** Builds the years of a file with every tax code a year can build or a visitor can type. */
function yearsWithEveryCode(): PayslipsCsvYear[] {
	// With Scotland chosen every code starts with S but NT and the emergency code
	const typedCodes = {
		restOfUk: ['K475 M1', '0T', 'NT', 'C1257L X', '1257L W1', 'K9999', '45T'],
		scottish: ['SK475 M1', 'S0T', 'NT', '1257L W1', 'SK9999', 'S45T']
	};
	const years: PayslipsCsvYear[] = [];
	for (const taxYear of TAX_YEARS) {
		for (const isScottish of [false, true]) {
			const codes = [
				undefined,
				...[
					...(isScottish ? typedCodes.scottish : typedCodes.restOfUk),
					...flatRateCodes(taxYear, isScottish).map(({ label }) => label)
				].map((text) => mustSucceed(readTaxCode(text, [taxYear], isScottish)))
			];
			for (const [index, taxCode] of codes.entries()) {
				const payFrequency = PAY_FREQUENCIES[index % PAY_FREQUENCIES.length];
				years.push({
					...yearFor({
						...EVERY_OPTION,
						taxYear,
						isScottish,
						taxCode,
						payFrequency,
						paydayDate: PAYDAY_WITH_EXTRA
					}),
					jobNumber: (index % 2) + 1
				});
			}
		}
	}
	return years;
}

/** Splits a file with no quoted field into its rows of cells. */
function cellsOf(csv: string): string[][] {
	return csv
		.split('\r\n')
		.slice(0, -1)
		.map((row) => row.split(','));
}

function columnOf(rows: readonly string[][], name: string): string[] {
	const index = rows[0].indexOf(name);
	return rows.slice(1).map((row) => row[index]);
}

function sumPence(amounts: readonly string[]): number {
	let pence = 0;
	for (const amount of amounts) {
		pence += Math.round(Number(amount) * PENCE_PER_POUND);
	}
	return pence;
}

describe('PAYSLIPS_CSV_COLUMNS', () => {
	it('should name the columns in lower case snake_case, each once', () => {
		const names = PAYSLIPS_CSV_COLUMNS.map(({ name }) => name);
		expect(names.filter((name) => !COLUMN_NAME_PATTERN.test(name))).toEqual([]);
		expect(new Set(names).size).toBe(names.length);
	});

	it('should be the header row of the file, column for column', () => {
		const [header] = cellsOf(payslipsCsv([yearFor()]));
		expect(header).toEqual(PAYSLIPS_CSV_COLUMNS.map(({ name }) => name));
		expect(header).toEqual(HEADER);
	});

	it('should give each line of a table of results a column, in the table order', () => {
		// A line's column is named as its label but for the relief, whose label is a sentence
		const namedAsLabels = RESULTS_LINES.slice(0, -1).map(({ label }) =>
			label.toLowerCase().replaceAll(/[ -]/g, '_')
		);
		expect(LINE_COLUMNS).toEqual([...namedAsLabels, 'pension_tax_relief']);
	});

	it('should say what each column holds in a sentence', () => {
		expect(PAYSLIPS_CSV_COLUMNS.filter(({ meaning }) => !/^[A-Z1-9].*\.$/.test(meaning))).toEqual(
			[]
		);
	});

	it('should close every backtick that opens text from the file', () => {
		expect(
			PAYSLIPS_CSV_COLUMNS.filter(({ meaning }) => meaning.split('`').length % 2 === 0)
		).toEqual([]);
	});

	it('should name the amount each running total adds up', () => {
		const toDateColumns = PAYSLIPS_CSV_COLUMNS.filter(({ name }) => name.endsWith(TO_DATE_SUFFIX));
		for (const { name, meaning } of toDateColumns) {
			expect(meaning, name).toContain(`\`${name.slice(0, -TO_DATE_SUFFIX.length)}\``);
		}
	});
});

describe('payslipsCsv', () => {
	it('should write a header row and a row for each payday, each ending in CRLF, with no byte order mark', () => {
		const csv = payslipsCsv([
			{
				taxYear: YEAR_2026_TO_2027,
				payFrequency: 'weekly',
				results: {
					taxCode: TAX_CODE,
					yearPayslips: [
						payslip(1, {
							grossPayPence: 123_456_789,
							incomeTaxPence: 5,
							takeHomePence: 123_456_784
						}),
						// A refund, which only income tax can be
						payslip(2, { grossPayPence: 10_000, incomeTaxPence: -1230, takeHomePence: 11_230 })
					]
				}
			}
		]);
		expect(csv).toBe(
			`${HEADER.join(',')}\r\n` +
				'2026-27,1,weekly,1,1,1257L,1234567.89,0.00,0.05,0.00,0.00,0.00,1234567.84,0.00,0.00,' +
				'1234567.89,0.05,1234567.84\r\n' +
				'2026-27,1,weekly,2,2,1257L,100.00,0.00,-12.30,0.00,0.00,0.00,112.30,0.00,0.00,' +
				'1234667.89,-12.25,1234680.14\r\n'
		);
	});

	it.for<{ payFrequency: PayFrequency; value: string; paydays: number; lastPeriod: string }>([
		{ payFrequency: 'monthly', value: 'monthly', paydays: 12, lastPeriod: '12' },
		{ payFrequency: 'four-weekly', value: 'four_weekly', paydays: 13, lastPeriod: '52' },
		{ payFrequency: 'two-weekly', value: 'two_weekly', paydays: 26, lastPeriod: '52' },
		{ payFrequency: 'weekly', value: 'weekly', paydays: 52, lastPeriod: '52' }
	])(
		'should write $paydays rows of $value for $payFrequency pay',
		({ payFrequency, value, paydays, lastPeriod }) => {
			const rows = cellsOf(payslipsCsv([yearFor({ payFrequency })]));
			expect(rows).toHaveLength(1 + paydays);
			expect(new Set(columnOf(rows, 'pay_frequency'))).toEqual(new Set([value]));
			expect(columnOf(rows, 'payday_number')).toEqual(
				Array.from({ length: paydays }, (element, index) => String(index + 1))
			);
			expect(columnOf(rows, 'tax_period').at(-1)).toBe(lastPeriod);
		}
	);

	it.for<{ payFrequency: PayFrequency; paydays: number; lastPeriod: string }>([
		{ payFrequency: 'four-weekly', paydays: 14, lastPeriod: '56' },
		{ payFrequency: 'two-weekly', paydays: 27, lastPeriod: '54' },
		{ payFrequency: 'weekly', paydays: 53, lastPeriod: '53' }
	])(
		'should end with the extra payday, as row $paydays, for $payFrequency pay',
		({ payFrequency, paydays, lastPeriod }) => {
			const year = yearFor({ payFrequency, paydayDate: PAYDAY_WITH_EXTRA });
			const rows = cellsOf(payslipsCsv([year]));
			expect(rows).toHaveLength(1 + paydays);
			expect(columnOf(rows, 'payday_number').at(-1)).toBe(String(paydays));
			expect(columnOf(rows, 'tax_period').at(-1)).toBe(lastPeriod);
			const { meaning } = must(PAYSLIPS_CSV_COLUMNS.find(({ name }) => name === 'tax_period'));
			expect(meaning).toContain(lastPeriod);
		}
	);

	it('should write the same columns from every calculator, whatever is chosen', () => {
		const hourly = mustSucceed(
			calculateHourlyPay({
				hourlyRatePence: 1800,
				hoursPerWeekHundredths: 3750,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		const requiredSalary = mustSucceed(
			findRequiredSalary({
				monthlyTargetPence: 250_000,
				payFrequency: 'four-weekly',
				taxYear: YEAR_2026_TO_2027,
				pension: EVERY_OPTION.pension
			})
		);
		const twoJobs = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [
					{ yearlySalaryPence: 3_000_000, payFrequency: 'monthly' },
					{ yearlySalaryPence: 800_000, payFrequency: 'weekly', isPensionIncome: true }
				]
			})
		);
		const comparison = compareYears({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			earlierTaxYear: YEAR_2025_TO_2026,
			laterTaxYear: YEAR_2026_TO_2027,
			isScottish: true
		});
		const files: PayslipsCsvYear[][] = [
			[yearFor()],
			[yearFor(EVERY_OPTION)],
			[yearFor({ isPensionIncome: true })],
			[{ taxYear: YEAR_2026_TO_2027, payFrequency: 'weekly', results: hourly.takeHome }],
			[
				{
					taxYear: YEAR_2026_TO_2027,
					payFrequency: 'four-weekly',
					results: requiredSalary.takeHome
				}
			],
			twoJobs.jobs.map((results, index) => ({
				taxYear: YEAR_2026_TO_2027,
				payFrequency: index === 0 ? 'monthly' : 'weekly',
				jobNumber: index + 1,
				results
			})),
			[
				{
					taxYear: YEAR_2025_TO_2026,
					payFrequency: 'two-weekly',
					results: mustSucceed(comparison.earlier)
				},
				{
					taxYear: YEAR_2026_TO_2027,
					payFrequency: 'two-weekly',
					results: mustSucceed(comparison.later)
				}
			]
		];
		for (const years of files) {
			const rows = cellsOf(payslipsCsv(years));
			expect(rows[0]).toEqual(HEADER);
			expect(rows.filter((row) => row.length !== HEADER.length)).toEqual([]);
		}
	});

	it('should write 0.00 in every row of a line the page leaves out', () => {
		const rows = cellsOf(payslipsCsv([yearFor()]));
		for (const name of ['pension', 'student_loan', 'postgraduate_loan', 'pension_tax_relief']) {
			expect(new Set(columnOf(rows, name)), name).toEqual(new Set(['0.00']));
		}
	});

	it.for<{ name: string; input: Partial<PayrollInput> }>([
		{ name: 'a salary alone', input: {} },
		{ name: 'every option', input: EVERY_OPTION },
		{ name: 'every option in Scotland', input: { ...EVERY_OPTION, isScottish: true } },
		{
			name: 'a salary sacrifice on weekly pay with an extra payday',
			input: {
				payFrequency: 'weekly',
				paydayDate: PAYDAY_WITH_EXTRA,
				pension: {
					type: 'salary-sacrifice',
					relief: 'salary-sacrifice',
					contribution: { kind: 'percentage', rateBp: 525, base: 'gross-pay' }
				}
			}
		}
	])(
		'should add up, in each column, to the yearly figure the page shows for $name',
		({ input }) => {
			const year = yearFor(input);
			const rows = cellsOf(payslipsCsv([year]));
			for (const [index, { figure }] of RESULTS_LINES.entries()) {
				const name = LINE_COLUMNS[index];
				expect(sumPence(columnOf(rows, name)), name).toBe(year.results.year[figure]);
			}
		}
	);

	it('should end each running total on the sum of its column', () => {
		const rows = cellsOf(payslipsCsv([yearFor(EVERY_OPTION)]));
		const toDateColumns = HEADER.filter((name) => name.endsWith(TO_DATE_SUFFIX));
		expect(toDateColumns).toHaveLength(3);
		for (const name of toDateColumns) {
			const amounts = columnOf(rows, name.slice(0, -TO_DATE_SUFFIX.length));
			const toDate = columnOf(rows, name);
			const lastToDate = must(toDate.at(-1));
			expect(toDate[0], name).toBe(amounts[0]);
			expect(sumPence([lastToDate]), name).toBe(sumPence(amounts));
		}
	});

	it('should write the Scottish code and tax for Scotland, and other tax for the rest of the UK', () => {
		const scottish = cellsOf(payslipsCsv([yearFor({ isScottish: true })]));
		const restOfUk = cellsOf(payslipsCsv([yearFor()]));
		expect(new Set(columnOf(scottish, 'tax_code'))).toEqual(new Set(['S1257L']));
		expect(new Set(columnOf(restOfUk, 'tax_code'))).toEqual(new Set(['1257L']));
		expect(columnOf(scottish, 'income_tax')).not.toEqual(columnOf(restOfUk, 'income_tax'));
	});

	it('should write both jobs in one file, each with its number, code, paydays and running totals', () => {
		const twoJobs = mustSucceed(
			calculateTwoJobs({
				taxYear: YEAR_2026_TO_2027,
				jobs: [
					{ yearlySalaryPence: 3_000_000, payFrequency: 'monthly' },
					// A pension paid through PAYE, which takes no National Insurance
					{ yearlySalaryPence: 800_000, payFrequency: 'weekly', isPensionIncome: true }
				]
			})
		);
		const [firstJob, secondJob] = twoJobs.jobs;
		const rows = cellsOf(
			payslipsCsv([
				{ taxYear: YEAR_2026_TO_2027, payFrequency: 'monthly', jobNumber: 1, results: firstJob },
				{ taxYear: YEAR_2026_TO_2027, payFrequency: 'weekly', jobNumber: 2, results: secondJob }
			])
		);
		expect(rows).toHaveLength(1 + 12 + 52);
		expect(rows[12].slice(0, 6)).toEqual([
			'2026-27',
			'1',
			'monthly',
			'12',
			'12',
			firstJob.taxCode.label
		]);
		expect(rows[13].slice(0, 6)).toEqual([
			'2026-27',
			'2',
			'weekly',
			'1',
			'1',
			secondJob.taxCode.label
		]);
		expect(new Set(columnOf(rows, 'national_insurance').slice(12))).toEqual(new Set(['0.00']));
		expect(sumPence(columnOf(rows, 'take_home_pay'))).toBe(twoJobs.combinedYear.takeHomePence);
		// Each job's running total starts again
		const toDate = columnOf(rows, 'take_home_pay_to_date');
		expect(sumPence([toDate[11]])).toBe(firstJob.year.takeHomePence);
		expect(toDate[12]).toBe(columnOf(rows, 'take_home_pay')[12]);
		expect(sumPence([toDate[63]])).toBe(secondJob.year.takeHomePence);
	});

	it('should write job 1 on every row of a file with one job', () => {
		const rows = cellsOf(payslipsCsv([yearFor()]));
		expect(new Set(columnOf(rows, 'job'))).toEqual(new Set(['1']));
	});

	it('should write two tax years in one file, the first given first', () => {
		const earlier = yearFor({ taxYear: YEAR_2025_TO_2026 });
		const later = yearFor();
		const rows = cellsOf(payslipsCsv([earlier, later]));
		expect(columnOf(rows, 'tax_year')).toEqual([
			...Array.from({ length: 12 }, () => '2025-26'),
			...Array.from({ length: 12 }, () => '2026-27')
		]);
		expect(sumPence(columnOf(rows, 'take_home_pay').slice(12))).toBe(
			later.results.year.takeHomePence
		);
		expect(sumPence([columnOf(rows, 'take_home_pay_to_date')[11]])).toBe(
			earlier.results.year.takeHomePence
		);
	});

	// Every code a year can build or a visitor can type, in each year, nation and pay frequency,
	// with every option chosen and an extra payday: the values the tests below hold the file to
	describe('with every tax code', () => {
		const csv = payslipsCsv(yearsWithEveryCode());
		const rows = cellsOf(csv);

		it('should hold more than 20 tax codes', () => {
			expect(new Set(columnOf(rows, 'tax_code')).size).toBeGreaterThan(20);
		});

		// Excel needs a byte order mark only to read text outside ASCII, and the file has none
		it('should write printable ASCII alone', () => {
			expect(ASCII_PATTERN.test(csv)).toBe(true);
		});

		it('should fill every cell with a value of its column type', () => {
			const patterns = {
				'Whole number': WHOLE_NUMBER_PATTERN,
				'Amount in pounds': AMOUNT_PATTERN,
				// Text is anything but nothing
				Text: /./
			};
			for (const { name, type } of PAYSLIPS_CSV_COLUMNS) {
				expect(
					columnOf(rows, name).filter((cell) => !patterns[type].test(cell)),
					name
				).toEqual([]);
			}
		});

		it('should write each text column in its fixed values or its form', () => {
			expect(new Set(columnOf(rows, 'pay_frequency'))).toEqual(new Set(PAY_FREQUENCY_VALUES));
			expect(new Set(columnOf(rows, 'job'))).toEqual(new Set(['1', '2']));
			expect(columnOf(rows, 'tax_code').filter((cell) => !TAX_CODE_PATTERN.test(cell))).toEqual([]);
			expect(columnOf(rows, 'tax_year').filter((cell) => !TAX_YEAR_PATTERN.test(cell))).toEqual([]);
		});

		it('should name each fixed value of pay_frequency in what the column holds', () => {
			const { meaning } = must(PAYSLIPS_CSV_COLUMNS.find(({ name }) => name === 'pay_frequency'));
			const values = new Set(columnOf(rows, 'pay_frequency'));
			for (const value of values) {
				expect(meaning).toContain(value);
			}
		});

		// OWASP's "CSV Injection" page: a spreadsheet can run a cell that starts with =, +, -, @, a
		// tab or a carriage return as a formula. Nothing guards against it, so this test holds that
		// no text the app writes can start that way. A minus sign only ever starts an amount
		it('should start no text cell with a character a spreadsheet reads as a formula', () => {
			const textColumns = PAYSLIPS_CSV_COLUMNS.filter(({ type }) => type === 'Text');
			expect(textColumns).toHaveLength(3);
			for (const { name } of textColumns) {
				expect(
					columnOf(rows, name).filter((cell) => /^[=+\-@\t\r]/.test(cell)),
					name
				).toEqual([]);
			}
		});

		// A spreadsheet turns text such as 2011-12 into a date, December 2011. A tax year's two
		// digits are past the months in every year offered, and no tax code is a number or holds
		// a date's separators
		it('should write no text a spreadsheet reads as a date or a number', () => {
			const taxYears = new Set(columnOf(rows, 'tax_year'));
			for (const taxYear of taxYears) {
				const { endYear } = must(TAX_YEAR_PATTERN.exec(taxYear)?.groups);
				expect(Number(endYear), taxYear).toBeGreaterThan(MONTHS_PER_YEAR);
			}
			expect(columnOf(rows, 'tax_code').filter((cell) => !Number.isNaN(Number(cell)))).toEqual([]);
		});
	});
});

describe('payslipsCsvFileName', () => {
	it('should name the file from the stem and the tax year', () => {
		expect(payslipsCsvFileName('take-home-pay', [yearFor()])).toBe(
			'take-home-pay-2026-to-2027.csv'
		);
	});

	it('should name a tax year once for two jobs in it', () => {
		const year = yearFor();
		expect(
			payslipsCsvFileName('two-jobs', [
				{ ...year, jobNumber: 1 },
				{ ...year, jobNumber: 2 }
			])
		).toBe('two-jobs-2026-to-2027.csv');
	});

	it('should name both tax years of a comparison, in the order given', () => {
		expect(
			payslipsCsvFileName('tax-year-comparison', [
				yearFor({ taxYear: YEAR_2025_TO_2026 }),
				yearFor()
			])
		).toBe('tax-year-comparison-2025-to-2026-and-2026-to-2027.csv');
	});
});
