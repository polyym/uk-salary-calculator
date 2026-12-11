import type { TaxYear } from '#lib/tax-years.ts';
import type { YearComparisonInput } from './year-comparison.ts';
import { describe, expect, it } from 'vitest';
import { noSuchDCodeMessage } from '#lib/errors.ts';
import { readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { compareYears, inYearOrder } from './year-comparison.ts';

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

// 2024 to 2025's tax and NI figures equal 2026 to 2027's but for the Scottish starter and basic
// bands, so only those, its dates and its loans differ. Its loans are sections 4.1 and 4.2 of
// HMRC's "Collection of student loans from 6 April 2024", read 4 December 2026, which has no Plan 5
const YEAR_2024_TO_2025: TaxYear = {
	...YEAR_2026_TO_2027,
	startYear: 2024,
	label: '2024 to 2025',
	// Appendix B of the Specification for PAYE Tax Table Routines v24.0, read 11 December 2026
	scottishBands: [
		{ upToPence: 230_600, rateBp: 1900 },
		{ upToPence: 1_399_100, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_499_000, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_729_500, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_139_500, rateBp: 900 }
	]
};

// The same holds for 2025 to 2026. Its loans are sections 4.1 and 4.2 of HMRC's "Collection of
// student loans from 6 April 2025" and the Student Loans Company's "Previous annual repayment
// thresholds", read 4 December 2026, with no Plan 5
const YEAR_2025_TO_2026: TaxYear = {
	...YEAR_2026_TO_2027,
	startYear: 2025,
	label: '2025 to 2026',
	// Appendix B of the Specification for PAYE Tax Table Routines v24.0, read 11 December 2026
	scottishBands: [
		{ upToPence: 282_700, rateBp: 1900 },
		{ upToPence: 1_492_100, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
	]
};

/** Compares two years that should both work out, and fails the test if either does not. */
function changesFor(input: YearComparisonInput) {
	return must(compareYears(input).changes);
}

describe('compareYears', () => {
	// Worked by hand: £35,000 paid monthly with Plan 2 pays £2,916.67 a month, £35,000.04 in the
	// year, with tax of £4,484.00 and NI of £1,793.88 in each year. Plan 2 takes (£2,916.67 less
	// £2,274.58) × 9% = £57.7881, so £57 a month and £684.00 in 2024 to 2025, and (£2,916.67 less
	// £2,448.75) × 9% = £42.1128, so £42 a month and £504.00 in 2026 to 2027, so take-home is
	// £28,038.16 against £28,218.16, £180.00 more. Each month's taxable pay is £2,916.67 less
	// £1,048.26 of free pay, £1,868.41, so £22,420.92 in each year
	it('should lay out the changes from 2024 to 2025 to 2026 to 2027 on £35,000 with Plan 2', () => {
		expect(
			changesFor({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				earlierTaxYear: YEAR_2024_TO_2025,
				laterTaxYear: YEAR_2026_TO_2027,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false }
			})
		).toEqual({
			columns: [
				{ period: 'yearly', kind: 'year', taxYearLabel: '2024 to 2025' },
				{ period: 'yearly', kind: 'year', taxYearLabel: '2026 to 2027' },
				{ period: 'yearly', kind: 'change' }
			],
			lines: [
				{ label: 'Gross pay', valuesPence: [3_500_004, 3_500_004, 0] },
				{ label: 'Income tax', valuesPence: [448_400, 448_400, 0] },
				{ label: 'National Insurance', valuesPence: [179_388, 179_388, 0] },
				{ label: 'Student loan', valuesPence: [68_400, 50_400, -18_000] },
				{ label: 'Take-home pay', valuesPence: [2_803_816, 2_821_816, 18_000] },
				{ label: 'Taxable pay', valuesPence: [2_242_092, 2_242_092, 0] }
			],
			takeHomeChangePence: 18_000
		});
	});

	// Worked by hand: Plan 5 has no figures in 2025 to 2026, so it takes nothing there and
	// take-home is £35,000.04 less £4,484.00 and £1,793.88, £28,722.16. In 2026 to 2027 it takes
	// (£2,916.67 less £2,083.33) × 9% = £75.0006, so £75 a month and £900.00 in the year, and
	// take-home falls by that much to £27,822.16
	it('should take Plan 5 in 2026 to 2027 alone', () => {
		const { lines, takeHomeChangePence } = changesFor({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: YEAR_2025_TO_2026,
			laterTaxYear: YEAR_2026_TO_2027,
			studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: false }
		});
		expect(
			lines.filter(({ label }) => label === 'Student loan' || label === 'Take-home pay')
		).toEqual([
			{ label: 'Student loan', valuesPence: [0, 90_000, 90_000] },
			{ label: 'Take-home pay', valuesPence: [2_872_216, 2_782_216, -90_000] }
		]);
		expect(takeHomeChangePence).toBe(-90_000);
	});

	it('should give the Plan 5 note in 2025 to 2026 alone', () => {
		const { earlier, later } = compareYears({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: YEAR_2025_TO_2026,
			laterTaxYear: YEAR_2026_TO_2027,
			studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: false }
		});
		expect([
			mustSucceed(earlier).isPlan5BeforeRepayments,
			mustSucceed(later).isPlan5BeforeRepayments
		]).toEqual([true, false]);
	});

	// Worked by hand: £35,000 paid weekly is £673.08 a payday. Paydays from Monday 6 April 2026
	// give 2025 to 2026 the 52 Mondays from 7 April 2025 to 30 March 2026, and 2026 to 2027 a 53rd
	// on Monday 5 April 2027, week 53. 2025 to 2026 pays £35,000.16 with tax of £4,484.00 and NI of
	// 52 × £34.49 = £1,793.48, leaving £28,722.68, and owes £4,486.03, £2.03 more. 2026 to 2027
	// pays £35,673.24, taxes week 53 alone, (£673.08 less £241.92) cut to £431 × 20% = £86.20, so
	// £4,570.20 in all, with NI of 53 × £34.49 = £1,827.97, leaving £29,275.07, and owes £4,620.64,
	// £50.44 more
	it.for<{
		year: 'earlier' | 'later';
		grossPayPence: number;
		incomeTaxPence: number;
		nationalInsurancePence: number;
		takeHomePence: number;
		taxDifferencePence: number;
	}>([
		{
			year: 'earlier',
			grossPayPence: 3_500_016,
			incomeTaxPence: 448_400,
			nationalInsurancePence: 179_348,
			takeHomePence: 2_872_268,
			taxDifferencePence: 203
		},
		{
			year: 'later',
			grossPayPence: 3_567_324,
			incomeTaxPence: 457_020,
			nationalInsurancePence: 182_797,
			takeHomePence: 2_927_507,
			taxDifferencePence: 5044
		}
	])(
		'should work out the $year year of £35,000 paid weekly on its own paydays',
		({
			year,
			grossPayPence,
			incomeTaxPence,
			nationalInsurancePence,
			takeHomePence,
			taxDifferencePence
		}) => {
			const takeHome = mustSucceed(
				compareYears({
					yearlySalaryPence: 3_500_000,
					payFrequency: 'weekly',
					earlierTaxYear: YEAR_2025_TO_2026,
					laterTaxYear: YEAR_2026_TO_2027,
					paydayDate: '2026-04-06'
				})[year]
			);
			expect(takeHome.year.grossPayPence).toBe(grossPayPence);
			expect(takeHome.year.incomeTaxPence).toBe(incomeTaxPence);
			expect(takeHome.year.nationalInsurancePence).toBe(nationalInsurancePence);
			expect(takeHome.year.takeHomePence).toBe(takeHomePence);
			expect(takeHome.taxDifferencePence).toBe(taxDifferencePence);
		}
	);

	// £35,000 paid weekly from Monday 6 April 2026, which gives 2026 to 2027 a 53rd payday
	const EXTRA_PAYDAY_INPUT: YearComparisonInput = {
		yearlySalaryPence: 3_500_000,
		payFrequency: 'weekly',
		earlierTaxYear: YEAR_2025_TO_2026,
		laterTaxYear: YEAR_2026_TO_2027,
		paydayDate: '2026-04-06'
	};

	it('should name 2026 to 2027 as the year with the extra payday', () => {
		expect(changesFor(EXTRA_PAYDAY_INPUT).extraPaydayTaxYear).toBe(YEAR_2026_TO_2027);
	});

	// Take-home pay rises from £28,722.68 to £29,275.07, by £552.39, mostly the extra payday
	it('should give the change in take-home pay that the extra payday brings', () => {
		const { lines, takeHomeChangePence } = changesFor(EXTRA_PAYDAY_INPUT);
		expect(lines.find(({ label }) => label === 'Take-home pay')?.valuesPence).toEqual([
			2_872_268, 2_927_507, 55_239
		]);
		expect(takeHomeChangePence).toBe(55_239);
	});

	// A blank field builds each year's own code. Worked by hand: £100,000 paid weekly is £1,923.08
	// a payday. With paydays from Monday 6 April 2026, 2025 to 2026 pays 52 × £1,923.08 =
	// £100,000.16, £0.16 over the £100,000 income limit, so the allowance falls by £0.08 to
	// £12,569.92, rounded up to the full £12,570: 1257L. 2026 to 2027 pays 53 × £1,923.08 =
	// £101,923.24, £1,923.24 over, so the allowance falls by £961.62 to £11,608.38, rounded up to
	// £11,609: 1160T (Income Tax Act 2007, section 35)
	it('should build each year its own code from its own pay when the field is blank', () => {
		const { earlier, later } = compareYears({
			yearlySalaryPence: 10_000_000,
			payFrequency: 'weekly',
			earlierTaxYear: YEAR_2025_TO_2026,
			laterTaxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06'
		});
		expect([mustSucceed(earlier).taxCode.label, mustSucceed(later).taxCode.label]).toEqual([
			'1257L',
			'1160T'
		]);
	});

	// Worked by hand: 6 April 2037 is a Monday too, so weekly paydays from Monday 6 April 2026 also
	// give 2037 to 2038 a 53rd, on Monday 5 April 2038. That year is written out with 2026 to
	// 2027's figures, as no year offered is that far from another. With an extra payday in each
	// year, neither is a payslip higher than the other
	it('should name no year when both years have an extra payday', () => {
		const yearWithMondaySixthApril: TaxYear = {
			...YEAR_2026_TO_2027,
			startYear: 2037,
			label: '2037 to 2038'
		};
		expect(
			changesFor({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				earlierTaxYear: YEAR_2026_TO_2027,
				laterTaxYear: yearWithMondaySixthApril,
				paydayDate: '2026-04-06'
			}).extraPaydayTaxYear
		).toBeUndefined();
	});

	// Each year offered has three rates, so D2 has no band in either and each gives its message,
	// with no changes. D2 is written out, since readTaxCode turns it away for such a year
	it('should give the D2 message in place of both years', () => {
		const taxCode: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 3,
			isCumulative: true,
			isWelsh: false,
			label: 'D2'
		};
		const comparison = compareYears({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: YEAR_2024_TO_2025,
			laterTaxYear: YEAR_2026_TO_2027,
			taxCode
		});
		expect(comparison).toEqual({
			earlier: { success: false, error: noSuchDCodeMessage(2, false) },
			later: { success: false, error: noSuchDCodeMessage(2, false) }
		});
	});

	// "d1" reads as D1, which each year offered holds, so both years work out. D1 taxes pay to
	// date, cut to whole pounds, at 45%, so the year's £35,000.04 takes £35,000 × 45% = £15,750.00,
	// the most on any payday staying below half its pay
	it('should work out D1 in both years', () => {
		const taxCode = must(mustSucceed(readTaxCode('d1', [YEAR_2026_TO_2027], false)));
		const { lines } = changesFor({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: YEAR_2024_TO_2025,
			laterTaxYear: YEAR_2026_TO_2027,
			taxCode
		});
		expect(lines.find(({ label }) => label === 'Income tax')?.valuesPence).toEqual([
			1_575_000, 1_575_000, 0
		]);
	});

	// A Scottish taxpayer's years differ, since each year has its own starter and basic bands
	// (Appendix B of HMRC's Specification for PAYE Tax Table Routines v24.0, read 11 December
	// 2026). £35,000 paid monthly on S1257L has £22,420.92 of taxable pay to date at month 12,
	// cut to £22,420. In 2024 to 2025 the basic band ends at £13,991 with £2,775.14 of tax:
	// £2,775.14 + £8,429 × 21% = £4,545.23. In 2026 to 2027 it ends at £16,956 with £3,351.53:
	// £3,351.53 + £5,464 × 21% = £4,498.97, £46.26 less
	it("should work a Scottish taxpayer's tax on each year's own bands", () => {
		const { lines, takeHomeChangePence } = changesFor({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: YEAR_2024_TO_2025,
			laterTaxYear: YEAR_2026_TO_2027,
			isScottish: true
		});
		expect(lines.find(({ label }) => label === 'Income tax')?.valuesPence).toEqual([
			454_523, 449_897, -4626
		]);
		expect(takeHomeChangePence).toBe(4626);
	});

	// A made-up year with two rates written out here, since every year offered has three: D1
	// has no band in it, so that year alone gives the message, and the other still works out
	it('should leave out the changes when only one year gives a message', () => {
		const twoRateYear: TaxYear = {
			...YEAR_2025_TO_2026,
			restOfUkBands: [{ upToPence: 3_770_000, rateBp: 2000 }, { rateBp: 4000 }]
		};
		const taxCode = must(mustSucceed(readTaxCode('D1', [YEAR_2026_TO_2027], false)));
		const comparison = compareYears({
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			earlierTaxYear: twoRateYear,
			laterTaxYear: YEAR_2026_TO_2027,
			taxCode
		});
		expect({
			earlier: comparison.earlier,
			isLaterWorkedOut: comparison.later.success,
			changes: comparison.changes
		}).toEqual({
			earlier: { success: false, error: noSuchDCodeMessage(1, false) },
			isLaterWorkedOut: true,
			changes: undefined
		});
	});
});

describe('inYearOrder', () => {
	it.for([
		{ order: 'earlier first', first: YEAR_2024_TO_2025, second: YEAR_2026_TO_2027 },
		{ order: 'later first', first: YEAR_2026_TO_2027, second: YEAR_2024_TO_2025 }
	])('should put the earlier year first when picked $order', ({ first, second }) => {
		expect(inYearOrder(first, second)).toEqual([YEAR_2024_TO_2025, YEAR_2026_TO_2027]);
	});
});
