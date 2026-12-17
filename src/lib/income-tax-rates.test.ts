import { describe, expect, it } from 'vitest';
import { PENCE_PER_POUND } from './constants.ts';
import { incomeTaxRateRows, incomeTaxSalaryRows } from './income-tax-rates.ts';
import { taxOwedForYear } from './payroll/income-tax.ts';
import { incomeTaxBands, TAX_YEARS } from './tax-years.ts';

// The 2026 to 2027 allowance and bands, written out so that these tests do not change when the
// year's data does
const YEAR = {
	personalAllowancePence: 1_257_000,
	taperThresholdPence: 10_000_000,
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

describe('incomeTaxSalaryRows', () => {
	// GOV.UK's "Income Tax rates and Personal Allowances" for 2026 to 2027, read 14 December 2026:
	// the taxable income bands with the allowance of £12,570 added, 37,700 + 12,570 = £50,270.
	// The higher rate's top, £125,140, is where the allowance runs out: at that salary it has
	// fallen by (125,140 − 100,000) ÷ 2 = £12,570, so taxable income is £125,140 as well
	it('should give each rate outside Scotland by salary', () => {
		expect(incomeTaxSalaryRows(YEAR, false)).toEqual([
			{
				name: 'Basic rate',
				rateBp: 2000,
				abovePence: 1_257_000,
				upToPence: 5_027_000,
				salary: '£12,571 to £50,270'
			},
			{
				name: 'Higher rate',
				rateBp: 4000,
				abovePence: 5_027_000,
				upToPence: 12_514_000,
				salary: '£50,271 to £125,140'
			},
			{ name: 'Additional rate', rateBp: 4500, abovePence: 12_514_000, salary: 'Over £125,140' }
		]);
	});

	// GOV.UK's "Income Tax in Scotland" for 2026 to 2027, read 14 December 2026:
	// 3,967 + 12,570 = £16,537, 16,956 + 12,570 = £29,526, 31,092 + 12,570 = £43,662 and
	// 62,430 + 12,570 = £75,000
	it('should give the six Scottish rates by salary', () => {
		expect(incomeTaxSalaryRows(YEAR, true).map(({ name, salary }) => [name, salary])).toEqual([
			['Starter rate', '£12,571 to £16,537'],
			['Basic rate', '£16,538 to £29,526'],
			['Intermediate rate', '£29,527 to £43,662'],
			['Higher rate', '£43,663 to £75,000'],
			['Advanced rate', '£75,001 to £125,140'],
			['Top rate', 'Over £125,140']
		]);
	});

	it.for(TAX_YEARS)(
		'should end each band of $label at the last pound of salary taxed in it',
		(taxYear) => {
			const taxableIncomePence = (salaryPence: number, isScottish: boolean): number =>
				taxOwedForYear(
					{ netIncomePence: salaryPence, adjustedNetIncomePence: salaryPence },
					taxYear,
					isScottish
				).taxableIncomePence;
			for (const isScottish of [false, true]) {
				const bands = incomeTaxBands(taxYear, isScottish);
				for (const [index, { upToPence }] of incomeTaxSalaryRows(taxYear, isScottish).entries()) {
					const bandTopPence = bands[index].upToPence;
					if (upToPence === undefined || bandTopPence === undefined) {
						expect(upToPence).toBe(bandTopPence);
					} else {
						expect(taxableIncomePence(upToPence, isScottish)).toBeLessThanOrEqual(bandTopPence);
						expect(taxableIncomePence(upToPence + PENCE_PER_POUND, isScottish)).toBeGreaterThan(
							bandTopPence
						);
					}
				}
			}
		}
	);
});
