import { describe, expect, it } from 'vitest';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { calculateTwoJobs } from '#lib/calculators/two-jobs.ts';
import { flatRateCodes } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { taxCodesGuide } from './tax-codes-guide.ts';
import { typedTaxCode } from './worked-example.ts';

// A published year whose figures stay as they are, for the examples worked by hand
const TAX_YEAR = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));

describe('taxCodesGuide', () => {
	it.for(TAX_YEARS)(
		'should take its codes, rates and limits from the data of $label',
		(taxYear) => {
			const guide = mustSucceed(taxCodesGuide(taxYear));
			expect(guide.personalAllowancePence).toBe(taxYear.personalAllowancePence);
			expect(guide.flatRateCodes).toEqual(flatRateCodes(taxYear, false));
			expect(guide.taper.thresholdPence).toBe(taxYear.taperThresholdPence);
			// The guide's wording relies on these: the standard code is the Scottish one without its
			// S, the taper's table runs from the whole allowance down to none, and the three second
			// jobs get the basic rate code, the next code up, and the basic rate code again
			expect(guide.scottishStandardCode).toBe(`S${guide.standardCode}`);
			expect(guide.taper.rows.at(0)).toMatchObject({
				allowancePence: taxYear.personalAllowancePence,
				code: guide.standardCode
			});
			expect(guide.taper.rows.at(-1)?.allowancePence).toBe(0);
			const [basicRateCode, higherRateCode] = guide.flatRateCodes.map(({ label }) => label);
			expect(guide.secondJob.basicRate.code).toBe(basicRateCode);
			expect(guide.secondJob.higherRate.code).toBe(higherRateCode);
			expect(guide.secondJob.nearHigherRate.code).toBe(basicRateCode);
		}
	);

	it('should give the figures the calculators give for the same inputs', () => {
		const guide = mustSucceed(taxCodesGuide(TAX_YEAR));
		const kCode = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 2_700_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEAR,
				taxCode: typedTaxCode('K475', TAX_YEAR, false)
			})
		);
		expect(guide.kCode.yearTaxPence).toBe(kCode.year.incomeTaxPence);
		const withBonus = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 4_200_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEAR,
				bonus: { amountPence: 1_000_000, paydayNumber: 6, isPensionable: false },
				taxCode: typedTaxCode('1257L M1', TAX_YEAR, false)
			})
		);
		expect(guide.emergency.yearTaxPence).toBe(withBonus.year.incomeTaxPence);
		const twoJobs = mustSucceed(
			calculateTwoJobs({
				taxYear: TAX_YEAR,
				jobs: [
					{ yearlySalaryPence: 4_800_000, payFrequency: 'monthly' },
					{ yearlySalaryPence: 600_000, payFrequency: 'monthly' }
				]
			})
		);
		expect(guide.secondJob.nearHigherRate).toEqual({
			mainSalaryPence: 4_800_000,
			code: twoJobs.jobs[1].taxCode.label,
			yearTaxPence: twoJobs.jobs[1].year.incomeTaxPence,
			underpaidPence: twoJobs.summary.taxDifferencePence
		});
	});

	// £30,000 a year on 1257L, by HMRC's Specification for PAYE Tax Table Routines v24.0,
	// paragraph 4.3.1. Free pay for code 1257 is two blocks of 500 at £416.67 a month and a rest
	// of 257: (257 × 10 + 9) ÷ 12 = £214.92 rounded up, so 833.34 + 214.92 = £1,048.26 a month.
	// By the same rule a week is 2 × 96.16 + (2,579 ÷ 52 = £49.60 rounded up) = £241.92. Twelve
	// months free 12 × 1,048.26 = £12,579.12.
	// Month 2: 5,000 − 2,096.52 = 2,903.48, cut to £2,903, at 20% = 580.60, less the 290.20
	// of month 1 = £290.40. The year: 30,000 − 12,579.12 = 17,420.88, cut to £17,420, at 20% =
	// £3,484.00. NI is (2,500 − 1,048) × 8% = £116.16 a month, £1,393.92 a year. Take-home pay:
	// 2,500 − 290.40 − 116.16 = £2,093.44, and 30,000 − 3,484.00 − 1,393.92 = £25,122.08
	it('should work a salary of £30,000 on the standard code as the PAYE routine does', () => {
		const guide = mustSucceed(taxCodesGuide(TAX_YEAR));
		expect(guide.standardCode).toBe('1257L');
		expect(guide.monthlyFreePayPence).toBe(104_826);
		expect(guide.weeklyFreePayPence).toBe(24_192);
		expect(guide.yearlyFreePayPence).toBe(1_257_912);
		expect(guide.standard).toEqual({
			yearlySalaryPence: 3_000_000,
			lines: [
				{ label: 'Gross pay', monthlyPence: 250_000, yearlyPence: 3_000_000 },
				{ label: 'Income tax', monthlyPence: 29_040, yearlyPence: 348_400 },
				{ label: 'National Insurance', monthlyPence: 11_616, yearlyPence: 139_392 },
				{ label: 'Take-home pay', monthlyPence: 209_344, yearlyPence: 2_512_208 }
			],
			yearTaxPence: 348_400
		});
		// On 1257L M1 every month is taxed as month 1: 2,500 − 1,048.26 = 1,451.74, cut to
		// £1,451, at 20% = £290.20, and 12 × 290.20 = £3,482.40
		expect(guide.emergency.steadyYearTaxPence).toBe(348_240);
	});

	// GOV.UK's example in "Understanding your employees' tax codes: what the letters mean": K475
	// on £27,000 is taxed on 27,000 + 4,750 = £31,750. By paragraphs 4.3.1 and 4.3.2 of the
	// PAYE specification the code adds (475 × 10 + 9) ÷ 12 = £396.59 a month, rounded up, so the
	// year is 27,000 + 4,759.08 = 31,759.08, cut to £31,759, at 20% = £6,351.80. On 1257L the
	// year is 27,000 − 12,579.12 = 14,420.88, cut to £14,420, at 20% = £2,884.00
	it('should work GOV.UK’s K code example', () => {
		expect(mustSucceed(taxCodesGuide(TAX_YEAR)).kCode).toEqual({
			code: 'K475',
			yearlySalaryPence: 2_700_000,
			addedPence: 475_908,
			yearTaxPence: 635_180,
			standardYearTaxPence: 288_400
		});
	});

	// £60,000 with no allowance. BR: 60,000 × 20% = £12,000. 0T goes through the bands:
	// 37,700 × 20% + 22,300 × 40% = 7,540 + 8,920 = £16,460. On 1257L: 60,000 − 12,579.12 =
	// 47,420.88, cut to £47,420: 7,540 + 9,720 × 40% = £11,428
	it('should tax a salary on BR at one rate and on 0T through the bands', () => {
		expect(mustSucceed(taxCodesGuide(TAX_YEAR)).noAllowance).toEqual({
			yearlySalaryPence: 6_000_000,
			standardYearTaxPence: 1_142_800,
			basicRateYearTaxPence: 1_200_000,
			zeroAllowanceYearTaxPence: 1_646_000
		});
	});

	// Income Tax Act 2007, section 35: £108,000 is £8,000 over the limit, so the allowance
	// falls by £4,000 to £8,570 and the code is 857T; at £120,000 it falls by £10,000 to £2,570.
	// It is gone at 100,000 + 2 × 12,570 = £125,140
	it('should lower the allowance and the code above the income limit', () => {
		expect(mustSucceed(taxCodesGuide(TAX_YEAR)).taper).toEqual({
			thresholdPence: 10_000_000,
			goneAtPence: 12_514_000,
			rows: [
				{ incomePence: 10_000_000, allowancePence: 1_257_000, code: '1257L' },
				{ incomePence: 10_800_000, allowancePence: 857_000, code: '857T' },
				{ incomePence: 12_000_000, allowancePence: 257_000, code: '257T' },
				{ incomePence: 12_514_000, allowancePence: 0, code: '0T' }
			]
		});
	});

	// A second job of £6,000 on BR pays 6,000 × 20% = £1,200, and on D0 6,000 × 40% = £2,400.
	// Beside a main job of £48,000 the tax owed on £54,000 is (54,000 − 12,570 = 41,430):
	// 37,700 × 20% + 3,730 × 40% = 7,540 + 1,492 = £9,032. The main job's payslips take
	// (48,000 − 12,579.12 = 35,420.88, cut to £35,420) × 20% = £7,084, and with the second
	// job's £1,200 that is £8,284: £748 too little
	it('should give a second job a flat-rate code, which can take too little', () => {
		const { secondJob } = mustSucceed(taxCodesGuide(TAX_YEAR));
		expect(secondJob.basicRate).toMatchObject({ code: 'BR', yearTaxPence: 120_000 });
		expect(secondJob.higherRate).toMatchObject({ code: 'D0', yearTaxPence: 240_000 });
		expect(secondJob.nearHigherRate).toMatchObject({
			code: 'BR',
			yearTaxPence: 120_000,
			underpaidPence: 74_800
		});
	});

	// A bonus of £10,000 in month 6 of a £42,000 salary. The tax owed for the year is
	// (52,000 − 12,570 = 39,430): 37,700 × 20% + 1,730 × 40% = 7,540 + 692 = £8,232. On 1257L
	// the year's payslips take (52,000 − 12,579.12 = 39,420.88, cut to £39,420): 7,540 +
	// 1,720 × 40% = £8,228. On 1257L M1 eleven months take (3,500 − 1,048.26 = 2,451.74, cut to
	// £2,451) × 20% = £490.20. Month 6 pays 13,500 − 1,048.26 = 12,451.74, cut to £12,451, against
	// a month's share of the bands: the first 37,700 ÷ 12 = £3,141.67 at 20% = 628.33, the next
	// 7,286.67, up to 125,140 ÷ 12 = £10,428.33, at 40% = 2,914.67, and the last 2,022.67 at 45% =
	// 910.20, which is £4,453.20. So the year takes 11 × 490.20 + 4,453.20 = £9,845.40, and
	// 9,845.40 − 8,228 = £1,617.40 more than on 1257L
	it('should take more tax from a bonus on an emergency code than on the standard code', () => {
		expect(mustSucceed(taxCodesGuide(TAX_YEAR)).emergency).toMatchObject({
			code: '1257L M1',
			yearlySalaryPence: 4_200_000,
			bonusPence: 1_000_000,
			cumulativeYearTaxPence: 822_800,
			yearTaxPence: 984_540,
			extraPence: 161_740
		});
	});
});
