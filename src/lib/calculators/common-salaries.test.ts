import { describe, expect, it } from 'vitest';
import { COMMON_SALARIES_PENCE } from '#lib/constants.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { takeHomeAtCommonSalaries } from './common-salaries.ts';

describe('takeHomeAtCommonSalaries', () => {
	it.for(TAX_YEARS)('should give a row for each common salary, in order, in $label', (taxYear) => {
		const rows = mustSucceed(takeHomeAtCommonSalaries(taxYear));
		expect(rows.map(({ yearlySalaryPence }) => yearlySalaryPence)).toEqual(COMMON_SALARIES_PENCE);
	});

	// Worked by hand for £30,000.00 in 2026 to 2027, a published year whose figures stay as they
	// are. Code 1257L gives free pay of £12,579.12 over 12 months, so the year's taxable pay, cut
	// to whole pounds, is £17,420. Outside Scotland the tax is 17,420 × 20% = £3,484.00. In
	// Scotland it is 3,967 × 19% + 12,989 × 20% + 464 × 21% = 753.73 + 2,597.80 + 97.44 =
	// £3,448.97. NI is (2,500 − 1,048) × 8% = £116.16 a month, £1,393.92 a year. A month outside
	// Scotland takes £290.40 of tax in most months: 2,500 − 290.40 − 116.16 = £2,093.44
	it('should give monthly and yearly take-home pay outside Scotland and in Scotland', () => {
		const taxYear = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));
		const rows = mustSucceed(takeHomeAtCommonSalaries(taxYear));
		expect(rows.find(({ yearlySalaryPence }) => yearlySalaryPence === 3_000_000)).toEqual({
			yearlySalaryPence: 3_000_000,
			restOfUk: { monthlyPence: 209_344, yearlyPence: 2_512_208 },
			scottish: { monthlyPence: 209_636, yearlyPence: 2_515_711 }
		});
	});
});
