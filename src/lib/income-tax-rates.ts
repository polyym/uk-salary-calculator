import type { TaxYear } from './tax-years.ts';
import { PENCE_PER_POUND } from './constants.ts';
import { formatWholePounds } from './money.ts';
import { incomeTaxBands } from './tax-years.ts';

// The names GOV.UK gives the rates, in the order of the bands
const REST_OF_UK_RATE_NAMES = ['Basic rate', 'Higher rate', 'Additional rate'];
const SCOTTISH_RATE_NAMES = [
	'Starter rate',
	'Basic rate',
	'Intermediate rate',
	'Higher rate',
	'Advanced rate',
	'Top rate'
];

interface IncomeTaxRateRow {
	readonly name: string;
	readonly rateBp: number;
	/** The taxable income the rate is charged on, in whole pounds, such as "£37,701 to £125,140" */
	readonly taxableIncome: string;
}

export interface IncomeTaxSalaryRow {
	readonly name: string;
	readonly rateBp: number;
	/** The salary above which the rate is charged: the top of the band below, in whole pounds */
	readonly abovePence: number;
	/** The highest salary the rate is charged on, in whole pounds; the last band has none */
	readonly upToPence?: number;
	/** The salary the rate is charged on, such as "£12,571 to £50,270" */
	readonly salary: string;
}

type AllowanceFigures = Pick<TaxYear, 'personalAllowancePence' | 'taperThresholdPence'>;

/**
 * Lays out a year's income tax rates for a table, lowest first, one row for each band of the
 * nation. Taxable income is income above the personal allowance, so the first band starts at
 * the first pound of it.
 */
export function incomeTaxRateRows(
	taxYear: Pick<TaxYear, 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): readonly IncomeTaxRateRow[] {
	const names = isScottish ? SCOTTISH_RATE_NAMES : REST_OF_UK_RATE_NAMES;
	const rows: IncomeTaxRateRow[] = [];
	// The top of the band below, which the last band, having no top, never sets
	let abovePence = 0;
	for (const [index, { upToPence, rateBp }] of incomeTaxBands(taxYear, isScottish).entries()) {
		rows.push({
			name: names[index],
			rateBp,
			taxableIncome: taxableIncomeText(abovePence, upToPence)
		});
		if (upToPence !== undefined) {
			abovePence = upToPence;
		}
	}
	return rows;
}

/**
 * Lays out a year's income tax rates by salary, lowest first, one row for each band of the
 * nation, for someone whose only income is the salary and who has the year's personal allowance.
 * The first band starts a pound above the allowance. A band's top is the highest salary whose
 * taxable income is still in the band, so a band that ends above the allowance's income limit
 * ends where the shrinking allowance puts it: GOV.UK's "Income Tax rates and Personal
 * Allowances" and "Income Tax in Scotland" give the bands in the same way.
 */
export function incomeTaxSalaryRows(
	taxYear: AllowanceFigures & Pick<TaxYear, 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): readonly IncomeTaxSalaryRow[] {
	const names = isScottish ? SCOTTISH_RATE_NAMES : REST_OF_UK_RATE_NAMES;
	const rows: IncomeTaxSalaryRow[] = [];
	let abovePence = taxYear.personalAllowancePence;
	for (const [index, band] of incomeTaxBands(taxYear, isScottish).entries()) {
		const upToPence =
			band.upToPence === undefined
				? undefined
				: salaryAtTaxableIncomePence(band.upToPence, taxYear);
		rows.push({
			name: names[index],
			rateBp: band.rateBp,
			abovePence,
			upToPence,
			salary:
				upToPence === undefined
					? `Over ${formatWholePounds(abovePence)}`
					: `${formatWholePounds(abovePence + PENCE_PER_POUND)} to ${formatWholePounds(upToPence)}`
		});
		if (upToPence !== undefined) {
			abovePence = upToPence;
		}
	}
	return rows;
}

function taxableIncomeText(abovePence: number, upToPence: number | undefined): string {
	if (upToPence === undefined) {
		return `Over ${formatWholePounds(abovePence)}`;
	}
	if (abovePence === 0) {
		return `Up to ${formatWholePounds(upToPence)}`;
	}
	return `${formatWholePounds(abovePence + PENCE_PER_POUND)} to ${formatWholePounds(upToPence)}`;
}

// Gives the highest salary, in whole pounds, whose taxable income is no more than a band's top
function salaryAtTaxableIncomePence(taxableIncomePence: number, taxYear: AllowanceFigures): number {
	const withFullAllowancePence = taxableIncomePence + taxYear.personalAllowancePence;
	if (withFullAllowancePence <= taxYear.taperThresholdPence) {
		return withFullAllowancePence;
	}
	// Above the income limit the allowance falls by half of the salary over it (Income Tax Act
	// 2007, section 35), so taxable income is the salary, less the allowance, plus that half:
	// salary = (2 × (taxable income + allowance) + limit) ÷ 3
	const salaryPence = (2 * withFullAllowancePence + taxYear.taperThresholdPence) / 3;
	return Math.floor(salaryPence / PENCE_PER_POUND) * PENCE_PER_POUND;
}
