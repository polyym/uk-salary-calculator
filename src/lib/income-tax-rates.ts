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

function taxableIncomeText(abovePence: number, upToPence: number | undefined): string {
	if (upToPence === undefined) {
		return `Over ${formatWholePounds(abovePence)}`;
	}
	if (abovePence === 0) {
		return `Up to ${formatWholePounds(upToPence)}`;
	}
	return `${formatWholePounds(abovePence + PENCE_PER_POUND)} to ${formatWholePounds(upToPence)}`;
}
