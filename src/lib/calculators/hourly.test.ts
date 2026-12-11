import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import { payCapMessage } from '#lib/errors.ts';
import { mustSucceed } from '#lib/testing.ts';
import { calculateHourlyPay } from './hourly.ts';

// 2026 to 2027's figures for the rest of the UK: GOV.UK's "Rates and thresholds for employers
// 2026 to 2027", "Income Tax rates and allowances for current and previous tax years" for the
// income limit, table 9.2 of HMRC's NI guidance for software developers 2026 to 2027 v1.1
// and Appendix A of the Specification for PAYE Tax Table Routines v24.0, read 1 and 2
// December 2026, sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April
// 2026", and the Pensions Regulator's "Automatic enrolment earnings thresholds" with article 3
// of SI 2021/314, read 4 December 2026. Written out so that these tests do not change when the
// year's data does
const YEAR_2026_TO_2027: TaxYear = {
	startYear: 2026,
	label: '2026 to 2027',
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
	],
	nationalInsuranceThresholds: {
		weekly: { primaryThresholdPence: 24_200, upperEarningsLimitPence: 96_700 },
		'two-weekly': { primaryThresholdPence: 48_400, upperEarningsLimitPence: 193_400 },
		'four-weekly': { primaryThresholdPence: 96_700, upperEarningsLimitPence: 386_700 },
		monthly: { primaryThresholdPence: 104_800, upperEarningsLimitPence: 418_900 }
	},
	nationalInsuranceMainRateBp: 800,
	nationalInsuranceAdditionalRateBp: 200,
	// The annual upper earnings limit, on GOV.UK's "Rates and thresholds for employers 2026 to
	// 2027", read 4 December 2026
	yearlyUpperEarningsLimitPence: 5_027_000,
	// The annual upper secondary threshold (under 21) on the same page, read 9 December 2026
	yearlyUpperSecondaryThresholdPence: 5_027_000,
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
		{ plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
	],
	postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
	// The yearly figures are those of sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9
	// December 2026
	pensionThresholds: {
		yearly: {
			qualifyingEarningsLowerLimitPence: 624_000,
			earningsTriggerPence: 1_000_000,
			qualifyingEarningsUpperLimitPence: 5_027_000
		},
		weekly: {
			qualifyingEarningsLowerLimitPence: 12_000,
			earningsTriggerPence: 19_200,
			qualifyingEarningsUpperLimitPence: 96_700
		},
		'two-weekly': {
			qualifyingEarningsLowerLimitPence: 24_000,
			earningsTriggerPence: 38_400,
			qualifyingEarningsUpperLimitPence: 193_400
		},
		'four-weekly': {
			qualifyingEarningsLowerLimitPence: 48_000,
			earningsTriggerPence: 76_800,
			qualifyingEarningsUpperLimitPence: 386_700
		},
		monthly: {
			qualifyingEarningsLowerLimitPence: 52_000,
			earningsTriggerPence: 83_300,
			qualifyingEarningsUpperLimitPence: 418_900
		}
	},
	// Section 20(1)(b) and (c) of the Pensions Act 2008, read 9 December 2026
	minimumTotalPensionContributionBp: 800,
	minimumEmployerPensionContributionBp: 300
};

describe('calculateHourlyPay', () => {
	// Worked by hand: £12.71 for 37.5 hours is 1,271p × 3,750 hundredths = 4,766,250, ÷ 100 =
	// 47,662.5p, an exact half penny, so £476.63, and × 52 = £24,784.76. £12.71 for 37.1 hours is
	// 1,271 × 3,710 = 4,715,410, ÷ 100 = 47,154.1p, so down to £471.54, and × 52 = £24,520.08. At
	// one hour a week, £192,307.69 an hour gives £9,999,999.88 a year, just under the
	// £10,000,000.00 cap, so the year still runs
	it.for<{
		row: string;
		hourlyRatePence: number;
		hoursPerWeekHundredths: number;
		weeklyPayPence: number;
		yearlySalaryPence: number;
	}>([
		{
			row: '£12.71 for 37.5 hours',
			hourlyRatePence: 1271,
			hoursPerWeekHundredths: 3750,
			weeklyPayPence: 47_663,
			yearlySalaryPence: 2_478_476
		},
		{
			row: '£12.71 for 37.1 hours',
			hourlyRatePence: 1271,
			hoursPerWeekHundredths: 3710,
			weeklyPayPence: 47_154,
			yearlySalaryPence: 2_452_008
		},
		{
			row: '£192,307.69 for one hour',
			hourlyRatePence: 19_230_769,
			hoursPerWeekHundredths: 100,
			weeklyPayPence: 19_230_769,
			yearlySalaryPence: 999_999_988
		}
	])(
		'should pay $weeklyPayPence pence a week and $yearlySalaryPence pence a year on $row',
		({ hourlyRatePence, hoursPerWeekHundredths, weeklyPayPence, yearlySalaryPence }) => {
			const hourlyPay = mustSucceed(
				calculateHourlyPay({
					hourlyRatePence,
					hoursPerWeekHundredths,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027
				})
			);
			expect(hourlyPay.weeklyPayPence).toBe(weeklyPayPence);
			expect(hourlyPay.yearlySalaryPence).toBe(yearlySalaryPence);
		}
	);

	// £12.71 for 37.5 hours, £24,784.76 a year, pays £476.63 a week exactly, and £2,065.3967 a
	// month, so £2,065.40
	it.for<{ payFrequency: PayFrequency; grossPayPence: number }>([
		{ payFrequency: 'weekly', grossPayPence: 47_663 },
		{ payFrequency: 'monthly', grossPayPence: 206_540 }
	])(
		'should pay £12.71 for 37.5 hours as $grossPayPence pence on a $payFrequency payslip',
		({ payFrequency, grossPayPence }) => {
			const hourlyPay = mustSucceed(
				calculateHourlyPay({
					hourlyRatePence: 1271,
					hoursPerWeekHundredths: 3750,
					payFrequency,
					taxYear: YEAR_2026_TO_2027
				})
			);
			expect(hourlyPay.takeHome.payslip.grossPayPence).toBe(grossPayPence);
		}
	);

	// Worked by hand, on 1257L. £12.71 for 37.5 hours paid monthly pays £24,784.80 in the year and
	// takes tax of £2,441.00 and NI of £976.68, leaving £21,367.12; weekly it pays £24,784.76 and
	// takes £2,440.80 and £976.04, leaving £21,367.92. £18.00 for 37.5 hours is 1,800p × 3,750
	// hundredths ÷ 100 = £675.00 a week, × 52 = £35,100.00 a year and ÷ 12 = £2,925.00 a month,
	// each exact, so monthly it pays £35,100.00 and takes £4,504.00 and £1,801.92, leaving
	// £28,794.08
	it.for<{
		row: string;
		hourlyRatePence: number;
		payFrequency: PayFrequency;
		grossPayPence: number;
		incomeTaxPence: number;
		nationalInsurancePence: number;
		takeHomePence: number;
	}>([
		{
			row: '£12.71 for 37.5 hours',
			hourlyRatePence: 1271,
			payFrequency: 'monthly',
			grossPayPence: 2_478_480,
			incomeTaxPence: 244_100,
			nationalInsurancePence: 97_668,
			takeHomePence: 2_136_712
		},
		{
			row: '£12.71 for 37.5 hours',
			hourlyRatePence: 1271,
			payFrequency: 'weekly',
			grossPayPence: 2_478_476,
			incomeTaxPence: 244_080,
			nationalInsurancePence: 97_604,
			takeHomePence: 2_136_792
		},
		{
			row: '£18.00 for 37.5 hours',
			hourlyRatePence: 1800,
			payFrequency: 'monthly',
			grossPayPence: 3_510_000,
			incomeTaxPence: 450_400,
			nationalInsurancePence: 180_192,
			takeHomePence: 2_879_408
		}
	])(
		'should give the year of $row on $payFrequency pay',
		({
			hourlyRatePence,
			payFrequency,
			grossPayPence,
			incomeTaxPence,
			nationalInsurancePence,
			takeHomePence
		}) => {
			const { year } = mustSucceed(
				calculateHourlyPay({
					hourlyRatePence,
					hoursPerWeekHundredths: 3750,
					payFrequency,
					taxYear: YEAR_2026_TO_2027
				})
			).takeHome;
			expect(year.grossPayPence).toBe(grossPayPence);
			expect(year.incomeTaxPence).toBe(incomeTaxPence);
			expect(year.nationalInsurancePence).toBe(nationalInsurancePence);
			expect(year.takeHomePence).toBe(takeHomePence);
		}
	);

	it('should work income tax on the Scottish bands for a Scottish taxpayer', () => {
		// Worked by hand, on S1257L. £18.00 for 37.5 hours paid monthly pays £35,100.00 in the year.
		// Free pay for the year is £12,579.12, so taxable pay is £22,520.88, cut to £22,520. Tax is
		// 19% of £3,967 = £753.73, 20% of the next £12,989 = £2,597.80 and 21% of the last £5,564 =
		// £1,168.44, so £4,519.97, where the rest of the UK takes £4,504.00. NI is the same,
		// £1,801.92, leaving £28,778.11
		const { year, taxCode } = mustSucceed(
			calculateHourlyPay({
				hourlyRatePence: 1800,
				hoursPerWeekHundredths: 3750,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				isScottish: true
			})
		).takeHome;
		expect(taxCode.label).toBe('S1257L');
		expect(year.incomeTaxPence).toBe(451_997);
		expect(year.nationalInsurancePence).toBe(180_192);
		expect(year.takeHomePence).toBe(2_877_811);
	});

	it('should pay overtime by hours at the typed rate, not at the rate the yearly salary gives', () => {
		// Worked by hand, on £12.71 for 37.5 hours paid monthly: 100 hours a month at 1.5 times the
		// typed £12.71 is 150 × £12.71 = £1,906.50, so the payslip is £2,065.40 + £1,906.50 =
		// £3,971.90. The yearly salary's rate, £24,784.76 for 1,950 hours, would pay 150 ×
		// £24,784.76 ÷ 1,950 = £1,906.52
		const { payslip } = mustSucceed(
			calculateHourlyPay({
				hourlyRatePence: 1271,
				hoursPerWeekHundredths: 3750,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				overtime: {
					kind: 'hours',
					lines: [{ hoursPerMonthHundredths: 10_000, multipleHundredths: 150 }],
					isPensionable: false
				}
			})
		).takeHome;
		expect(payslip.grossPayPence).toBe(397_190);
	});

	it('should pay the same weekly pay on the extra payday of a year that has one', () => {
		// Worked by hand: weekly paydays from Monday 6 April 2026 reach a 53rd on Monday 5 April
		// 2027, so £12.71 for 37.5 hours pays 53 × £476.63 = £25,261.39 in the year
		const { takeHome } = mustSucceed(
			calculateHourlyPay({
				hourlyRatePence: 1271,
				hoursPerWeekHundredths: 3750,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06'
			})
		);
		expect(takeHome.year.grossPayPence).toBe(2_526_139);
	});

	it('should give the pay cap message for a year over £10,000,000.00', () => {
		// Worked by hand: £192,307.70 for one hour a week is £10,000,000.40 a year
		expect(
			calculateHourlyPay({
				hourlyRatePence: 19_230_770,
				hoursPerWeekHundredths: 100,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		).toEqual({ success: false, error: payCapMessage('£10,000,000.00') });
	});
});
