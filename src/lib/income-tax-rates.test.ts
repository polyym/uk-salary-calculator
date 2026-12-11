import { describe, expect, it } from 'vitest';
import { incomeTaxRateRows } from './income-tax-rates.ts';
import { TAX_YEARS } from './tax-years.ts';

// The 2026 to 2027 bands, written out so that these tests do not change when the year's data
// does
const YEAR = {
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
	]
};

describe('incomeTaxRateRows', () => {
	it('should name each rate outside Scotland and start each band a pound above the last', () => {
		expect(incomeTaxRateRows(YEAR, false)).toEqual([
			{ name: 'Basic rate', rateBp: 2000, taxableIncome: 'Up to £37,700' },
			{ name: 'Higher rate', rateBp: 4000, taxableIncome: '£37,701 to £125,140' },
			{ name: 'Additional rate', rateBp: 4500, taxableIncome: 'Over £125,140' }
		]);
	});

	it('should name the six Scottish rates', () => {
		expect(incomeTaxRateRows(YEAR, true)).toEqual([
			{ name: 'Starter rate', rateBp: 1900, taxableIncome: 'Up to £3,967' },
			{ name: 'Basic rate', rateBp: 2000, taxableIncome: '£3,968 to £16,956' },
			{ name: 'Intermediate rate', rateBp: 2100, taxableIncome: '£16,957 to £31,092' },
			{ name: 'Higher rate', rateBp: 4200, taxableIncome: '£31,093 to £62,430' },
			{ name: 'Advanced rate', rateBp: 4500, taxableIncome: '£62,431 to £125,140' },
			{ name: 'Top rate', rateBp: 4800, taxableIncome: 'Over £125,140' }
		]);
	});

	// A year with a band more or fewer than there are names would show a row with no name
	it.for(TAX_YEARS)('should have a name for every band of $label', (taxYear) => {
		for (const isScottish of [false, true]) {
			const names = incomeTaxRateRows(taxYear, isScottish).map(({ name }) => name);
			expect(names).not.toContain(undefined);
			expect(names.at(-1)).toBe(isScottish ? 'Top rate' : 'Additional rate');
		}
	});
});
