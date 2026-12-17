import { describe, expect, it } from 'vitest';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { PENCE_PER_POUND } from '#lib/constants.ts';
import { incomeTaxSalaryRows } from '#lib/income-tax-rates.ts';
import { taxOwedForYear } from '#lib/payroll/income-tax.ts';
import { allowanceGoneAtPence } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { scottishBreakEven, scottishIncomeTaxGuide } from './scottish-income-tax-guide.ts';
import { typedTaxCode } from './worked-example.ts';

// A published year whose figures stay as they are, for the examples worked by hand
const TAX_YEAR = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));

describe('scottishIncomeTaxGuide', () => {
	it.for(TAX_YEARS)('should take its rates and limits from the data of $label', (taxYear) => {
		const guide = mustSucceed(scottishIncomeTaxGuide(taxYear));
		expect(guide.personalAllowancePence).toBe(taxYear.personalAllowancePence);
		expect(guide.taperThresholdPence).toBe(taxYear.taperThresholdPence);
		expect(guide.allowanceGoneAtPence).toBe(allowanceGoneAtPence(taxYear));
		expect(guide.scottishRows).toEqual(incomeTaxSalaryRows(taxYear, true));
		expect(guide.restOfUkRows).toEqual(incomeTaxSalaryRows(taxYear, false));
		expect(guide.nationalInsuranceRateBp).toBe(taxYear.nationalInsuranceMainRateBp);
		expect(guide.upperEarningsLimitPence).toBe(taxYear.yearlyUpperEarningsLimitPence);
		// The guide's wording relies on these: the Scottish higher rate starts below the rest of
		// the UK's and below the pay at which the main rate of National Insurance stops, both
		// salaries of the pay rise lie between the two, and the emergency code has no S
		expect(guide.higherRateAbovePence).toBeLessThan(guide.restOfUkHigherRateAbovePence);
		expect(guide.rise.fromSalaryPence).toBeGreaterThan(guide.higherRateAbovePence);
		expect(guide.rise.toSalaryPence).toBeLessThan(guide.upperEarningsLimitPence);
		expect(guide.standardCode).toBe(`S${guide.emergency.code.replace(' M1', '')}`);
	});

	it('should give the figures the calculator gives for the same inputs', () => {
		const guide = mustSucceed(scottishIncomeTaxGuide(TAX_YEAR));
		const takeHomePence = (isScottish: boolean): number =>
			mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 4_800_000,
					payFrequency: 'monthly',
					taxYear: TAX_YEAR,
					isScottish
				})
			).year.takeHomePence;
		expect(guide.comparison[3]).toEqual({
			yearlySalaryPence: 4_800_000,
			scottishTakeHomePence: takeHomePence(true),
			differencePence: takeHomePence(true) - takeHomePence(false)
		});
		const onEmergencyCode = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 4_200_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEAR,
				isScottish: true,
				taxCode: typedTaxCode('1257L M1', TAX_YEAR, true)
			})
		);
		expect(guide.emergency).toEqual({
			code: '1257L M1',
			yearlySalaryPence: 4_200_000,
			yearTaxPence: onEmergencyCode.year.incomeTaxPence,
			underpaidPence: onEmergencyCode.taxDifferencePence
		});
	});

	// £30,000 in 2026 to 2027. Code S1257L gives free pay of £12,579.12 over 12 months, so the
	// year's taxable pay, cut to whole pounds, is £17,420. Scotland: 3,967 × 19% + 12,989 × 20% +
	// 464 × 21% = 753.73 + 2,597.80 + 97.44 = £3,448.97. Elsewhere: 17,420 × 20% = £3,484.00. NI
	// is (2,500 − 1,048) × 8% × 12 = £1,393.92 in both. Take-home pay: 30,000 − 3,448.97 −
	// 1,393.92 = £25,157.11 in Scotland and 30,000 − 3,484.00 − 1,393.92 = £25,122.08 elsewhere,
	// £35.03 less.
	// £60,000: taxable pay is £47,420. Scotland: 753.73 + 2,597.80 + 14,136 × 21% + 16,328 × 42% =
	// 753.73 + 2,597.80 + 2,968.56 + 6,857.76 = £13,177.85. Elsewhere: 37,700 × 20% + 9,720 × 40%
	// = 7,540 + 3,888 = £11,428.00. NI is (4,189 − 1,048) × 8% + (5,000 − 4,189) × 2% = 251.28 +
	// 16.22 = £267.50 a month, £3,210.00 a year. Take-home pay: 60,000 − 13,177.85 − 3,210 =
	// £43,612.15 in Scotland and 60,000 − 11,428 − 3,210 = £45,362.00 elsewhere, £1,749.85 more
	it('should compare take-home pay at £30,000 and at £60,000', () => {
		const { comparison } = mustSucceed(scottishIncomeTaxGuide(TAX_YEAR));
		expect(comparison[1]).toEqual({
			yearlySalaryPence: 3_000_000,
			scottishTakeHomePence: 2_515_711,
			differencePence: 3503
		});
		expect(comparison[4]).toEqual({
			yearlySalaryPence: 6_000_000,
			scottishTakeHomePence: 4_361_215,
			differencePence: -174_985
		});
	});

	// Between £43,662 and £50,270 a Scottish taxpayer pays 42% tax and 8% NI, so a rise of
	// £1,200 keeps 1,200 × (100% − 42% − 8%) = £600. Elsewhere it keeps 1,200 × (100% − 20% − 8%)
	// = £864
	it('should keep half of a pay rise where the higher rate meets the main rate of NI', () => {
		const guide = mustSucceed(scottishIncomeTaxGuide(TAX_YEAR));
		expect(guide.higherRateBp).toBe(4200);
		expect(guide.higherRateAbovePence).toBe(4_366_200);
		expect(guide.rise).toEqual({
			fromSalaryPence: 4_560_000,
			toSalaryPence: 4_680_000,
			scottishKeptPence: 60_000,
			restOfUkKeptPence: 86_400
		});
	});

	// GOV.UK's "Tax on your private pension contributions: tax relief", read 14 December 2026:
	// the scheme claims 20%, and a Scottish taxpayer can claim 1% more on income taxed at 21%,
	// 22% at 42%, 25% at 45% and 28% at 48%. Each is the rate less the basic rate of 20%
	it('should give the pension relief to claim at each rate above the basic rate', () => {
		expect(mustSucceed(scottishIncomeTaxGuide(TAX_YEAR)).pension).toEqual({
			hmrcBp: 2000,
			starterRateBp: 1900,
			claims: [
				{ name: 'Intermediate rate', rateBp: 100 },
				{ name: 'Higher rate', rateBp: 2200 },
				{ name: 'Advanced rate', rateBp: 2500 },
				{ name: 'Top rate', rateBp: 2800 }
			]
		});
	});

	// A Scottish taxpayer on £42,000 with code 1257L M1. Each month takes (3,500 − 1,048.26 =
	// 2,451.74, cut to £2,451) × 20% = £490.20, which is £5,882.40 a year. The tax owed at
	// Scottish rates is (42,000 − 12,570 = 29,430): 3,967 × 19% + 12,989 × 20% + 12,474 × 21% =
	// 753.73 + 2,597.80 + 2,619.54 = £5,971.07, which is £88.67 more
	it('should tax a Scottish taxpayer’s emergency code at the rates of the rest of the UK', () => {
		expect(mustSucceed(scottishIncomeTaxGuide(TAX_YEAR)).emergency).toMatchObject({
			yearTaxPence: 588_240,
			underpaidPence: 8867
		});
	});
});

describe('scottishBreakEven', () => {
	// A Scottish taxpayer saves 1% on the starter band and pays 1% more on the intermediate band,
	// so the tax is equal where intermediate income equals the starter band's width. 2026 to
	// 2027: the starter band is £3,967 wide, which saves 3,967 × 1% = £39.67, and the
	// intermediate rate starts at £29,526, so 29,526 + 3,967 = £33,493. 2025 to 2026: £2,827
	// wide, 27,491 + 2,827 = £30,318. 2024 to 2025: £2,306 wide, 26,561 + 2,306 = £28,867
	it.for([
		{ startYear: 2026, salaryPence: 3_349_300, largestSavingPence: 3967 },
		{ startYear: 2025, salaryPence: 3_031_800, largestSavingPence: 2827 },
		{ startYear: 2024, salaryPence: 2_886_700, largestSavingPence: 2306 }
	])(
		'should find the salary of equal tax and the largest saving in $startYear',
		({ startYear, ...breakEven }) => {
			const taxYear = must(TAX_YEARS.find((year) => year.startYear === startYear));
			expect(scottishBreakEven(taxYear)).toEqual(breakEven);
		}
	);

	it.for(TAX_YEARS)('should find the last pound of equal or lower tax in $label', (taxYear) => {
		const { salaryPence } = must(scottishBreakEven(taxYear));
		const extraTaxPence = (yearlySalaryPence: number): number => {
			const income = {
				netIncomePence: yearlySalaryPence,
				adjustedNetIncomePence: yearlySalaryPence
			};
			return (
				taxOwedForYear(income, taxYear, true).taxPence -
				taxOwedForYear(income, taxYear, false).taxPence
			);
		};
		expect(extraTaxPence(salaryPence)).toBeLessThanOrEqual(0);
		expect(extraTaxPence(salaryPence + PENCE_PER_POUND)).toBeGreaterThan(0);
	});

	it('should find none where the Scottish rates are never lower', () => {
		const sameBands = { ...TAX_YEAR, scottishBands: TAX_YEAR.restOfUkBands };
		expect(scottishBreakEven(sameBands)).toBeUndefined();
	});
});
