import { describe, expect, it } from 'vitest';
import { checkTaxCodeForYear, readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { FULL_RATE_BP, PENCE_PER_POUND, SCOTTISH_BASIC_RATE_BAND_INDEX } from './constants.ts';
import { noSuchDCodeMessage } from './errors.ts';
import { must } from './testing.ts';
import {
	employerRatesUrl,
	incomeTaxBands,
	listTaxYearLabels,
	shortTaxYearLabel,
	TAX_YEARS,
	type PayFrequency,
	type TaxBand
} from './tax-years.ts';

// HMRC's figures, the same in each year offered: GOV.UK's "Rates and thresholds
// for employers" for each year, "Income Tax rates and allowances for current and
// previous tax years" for the income limit, and HMRC's NI guidance for software
// developers 2024 to 2025 v2.0, 2025 to 2026 v1.1 and 2026 to 2027 v1.1, read 1
// and 2 December 2026
const FIGURES_IN_EACH_YEAR = {
	personalAllowancePence: 1_257_000,
	taperThresholdPence: 10_000_000,
	restOfUkBands: [
		{ upToPence: 3_770_000, rateBp: 2000 },
		{ upToPence: 12_514_000, rateBp: 4000 },
		{ rateBp: 4500 }
	],
	nationalInsuranceThresholds: {
		weekly: { primaryThresholdPence: 24_200, upperEarningsLimitPence: 96_700 },
		'two-weekly': { primaryThresholdPence: 48_400, upperEarningsLimitPence: 193_400 },
		'four-weekly': { primaryThresholdPence: 96_700, upperEarningsLimitPence: 386_700 },
		monthly: { primaryThresholdPence: 104_800, upperEarningsLimitPence: 418_900 }
	},
	nationalInsuranceMainRateBp: 800,
	nationalInsuranceAdditionalRateBp: 200,
	// The annual upper earnings limit on GOV.UK's "Rates and thresholds for employers" for each
	// year, read 4 December 2026, is £50,270, where the basic rate ends
	yearlyUpperEarningsLimitPence: 5_027_000,
	// The annual upper secondary threshold (under 21) on the same pages, read 9 December 2026
	yearlyUpperSecondaryThresholdPence: 5_027_000,
	// The Pensions Regulator's "Automatic enrolment earnings thresholds", the same table in
	// each year offered, and article 3 of SI 2021/314, read 4 December 2026: the rounded
	// figures, so £4,189 a month and not £50,270 ÷ 12. The yearly figures are those of sections
	// 3(1)(c) and 13(1) of the Pensions Act 2008, read 9 December 2026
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

// The stored loan figures: sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6
// April" 2024, 2025 and 2026, and the Student Loans Company's "Previous annual repayment
// thresholds", read 4 December 2026. Plan 5 has no figures before 2026 to 2027, and the
// postgraduate loan is the same in each year
const POSTGRADUATE_LOAN = { yearlyThresholdPence: 2_100_000, rateBp: 600 };

// The Scottish bands above the basic rate, the same in each year offered, while the starter
// and basic bands end at their own figures in each: GOV.UK's "Rates and thresholds for
// employers" for each year, Appendix B of HMRC's Specification for PAYE Tax Table Routines
// v24.0, and the Scottish Rate Resolutions for the three years (motions S6M-12252, S6M-16531
// and S6M-20844 of the Scottish Parliament), read 11 December 2026
const SCOTTISH_BANDS_ABOVE_BASIC = [
	{ upToPence: 3_109_200, rateBp: 2100 },
	{ upToPence: 6_243_000, rateBp: 4200 },
	{ upToPence: 12_514_000, rateBp: 4500 },
	{ rateBp: 4800 }
];

// The annual NI primary threshold and upper earnings limit on GOV.UK's employer pages
const ANNUAL_PRIMARY_THRESHOLD_POUNDS = 12_570;
const ANNUAL_UPPER_EARNINGS_LIMIT_POUNDS = 50_270;

// One week or one month is the annual figure ÷ 52 or ÷ 12 to the nearest pound
// (HMRC's NI guidance 2026 to 2027 v1.1, section 5): £1,047.50 gives £1,048, and
// £4,189.17 gives £4,189, not £4,190. Two or four weeks is the annual figure ÷ 52
// × the weeks (SSCR 2001 regulation 11(2A)(c) and (3)(c)), rounded up to the pound
// (regulation 11(4)): £483.46 gives £484, and £3,866.92 gives £3,867.
const PERIOD_POUNDS_FROM_ANNUAL: Readonly<Record<PayFrequency, (annualPounds: number) => number>> =
	{
		weekly: (annualPounds) => Math.round(annualPounds / 52),
		'two-weekly': (annualPounds) => Math.ceil((annualPounds / 52) * 2),
		'four-weekly': (annualPounds) => Math.ceil((annualPounds / 52) * 4),
		monthly: (annualPounds) => Math.round(annualPounds / 12)
	};

// D codes as readTaxCode reads them, written out so that these tests do not lean on it: D0
// is the second band and D1 the third, a D digit plus one
const CODE_D0: TaxCode = {
	kind: 'flat-rate',
	bandIndex: 1,
	isCumulative: true,
	isWelsh: false,
	label: 'D0'
};
const CODE_D1: TaxCode = { ...CODE_D0, bandIndex: 2, label: 'D1' };
const CODE_D2: TaxCode = { ...CODE_D0, bandIndex: 3, label: 'D2' };
// Scottish D codes the same way: SD0 is the third band, above the starter and basic rates,
// a D digit plus two
const CODE_SD0: TaxCode = { ...CODE_D0, bandIndex: 2, label: 'SD0' };
const CODE_SD1: TaxCode = { ...CODE_D0, bandIndex: 3, label: 'SD1' };
const CODE_SD2: TaxCode = { ...CODE_D0, bandIndex: 4, label: 'SD2' };
const CODE_SD3: TaxCode = { ...CODE_D0, bandIndex: 5, label: 'SD3' };
const CODE_SD4: TaxCode = { ...CODE_D0, bandIndex: 6, label: 'SD4' };

function bandTopsPence(bands: readonly TaxBand[]): number[] {
	return bands.flatMap((band) => band.upToPence ?? []);
}

function taxAtBandTopsPence(bands: readonly TaxBand[]): number[] {
	const taxesPence: number[] = [];
	// Pence times basis points, divided once for each figure
	let scaledTax = 0;
	let lowerPence = 0;
	for (const band of bands) {
		if (band.upToPence === undefined) {
			break;
		}
		scaledTax += (band.upToPence - lowerPence) * band.rateBp;
		taxesPence.push(scaledTax / FULL_RATE_BP);
		lowerPence = band.upToPence;
	}
	return taxesPence;
}

describe('shortTaxYearLabel', () => {
	it.for<{ startYear: number; expected: string }>([
		{ startYear: 2026, expected: '2026/27' },
		// The second year keeps both its digits when the first is 0, and at a new century
		{ startYear: 2008, expected: '2008/09' },
		{ startYear: 2099, expected: '2099/00' }
	])('should give $expected for the year from $startYear', ({ startYear, expected }) => {
		expect(shortTaxYearLabel({ startYear })).toBe(expected);
	});
});

describe('listTaxYearLabels', () => {
	it('should list the labels oldest first, given the years newest first', () => {
		expect(
			listTaxYearLabels([
				{ label: '2026 to 2027' },
				{ label: '2025 to 2026' },
				{ label: '2024 to 2025' }
			])
		).toBe('2024 to 2025, 2025 to 2026 and 2026 to 2027');
	});
});

describe('employerRatesUrl', () => {
	it("should put the year's label in the address with hyphens", () => {
		expect(employerRatesUrl({ label: '2026 to 2027' })).toBe(
			'https://www.gov.uk/guidance/rates-and-thresholds-for-employers-2026-to-2027'
		);
	});
});

describe('incomeTaxBands', () => {
	it.for(TAX_YEARS)(
		'should pick the Scottish bands only for a Scottish taxpayer in $label',
		(year) => {
			expect(incomeTaxBands(year, true)).toBe(year.scottishBands);
			expect(incomeTaxBands(year, false)).toBe(year.restOfUkBands);
		}
	);
});

describe('TAX_YEARS', () => {
	it(`should hold HMRC's figures for each year offered, newest first`, () => {
		expect(TAX_YEARS).toEqual([
			{
				startYear: 2026,
				label: '2026 to 2027',
				...FIGURES_IN_EACH_YEAR,
				scottishBands: [
					{ upToPence: 396_700, rateBp: 1900 },
					{ upToPence: 1_695_600, rateBp: 2000 },
					...SCOTTISH_BANDS_ABOVE_BASIC
				],
				studentLoanPlans: [
					{ plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
					{ plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
					{ plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
					{ plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
				],
				postgraduateLoan: POSTGRADUATE_LOAN
			},
			{
				startYear: 2025,
				label: '2025 to 2026',
				...FIGURES_IN_EACH_YEAR,
				scottishBands: [
					{ upToPence: 282_700, rateBp: 1900 },
					{ upToPence: 1_492_100, rateBp: 2000 },
					...SCOTTISH_BANDS_ABOVE_BASIC
				],
				studentLoanPlans: [
					{ plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
					{ plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
					{ plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
				],
				postgraduateLoan: POSTGRADUATE_LOAN
			},
			{
				startYear: 2024,
				label: '2024 to 2025',
				...FIGURES_IN_EACH_YEAR,
				scottishBands: [
					{ upToPence: 230_600, rateBp: 1900 },
					{ upToPence: 1_399_100, rateBp: 2000 },
					...SCOTTISH_BANDS_ABOVE_BASIC
				],
				studentLoanPlans: [
					{ plan: 'plan-1', yearlyThresholdPence: 2_499_000, rateBp: 900 },
					{ plan: 'plan-2', yearlyThresholdPence: 2_729_500, rateBp: 900 },
					{ plan: 'plan-4', yearlyThresholdPence: 3_139_500, rateBp: 900 }
				],
				postgraduateLoan: POSTGRADUATE_LOAN
			}
		]);
	});

	// GOV.UK's Income Tax rates pages, read 2 December 2026, end the basic rate at
	// £50,270 in 2026 to 2027 and 2025 to 2026; 2024 to 2025 has the same allowance
	// and basic band
	it.for(TAX_YEARS)('should end the basic rate at £50,270 of pay in $label', (year) => {
		const [basicBandTopPence] = bandTopsPence(year.restOfUkBands);
		expect(year.personalAllowancePence + basicBandTopPence).toBe(5_027_000);
	});

	// Above £100,000 the allowance falls by half the excess (Income Tax Act 2007,
	// section 35), so it reaches nil at £100,000 + 2 × £12,570 = £125,140
	it.for(TAX_YEARS)(
		'should end the personal allowance at the top of the 40% band in $label',
		(year) => {
			const allowanceEndsPence = year.taperThresholdPence + 2 * year.personalAllowancePence;
			expect(allowanceEndsPence).toBe(12_514_000);
			expect(allowanceEndsPence).toBe(bandTopsPence(year.restOfUkBands)[1]);
		}
	);

	// Appendix A of HMRC's Specification for PAYE Tax Table Routines v24.0, read 1 and
	// 2 December 2026: cumulative annual tax of £7,540 at £37,700 and £42,516 at £125,140
	it.for(TAX_YEARS)('should give the published tax at the top of each band in $label', (year) => {
		expect(taxAtBandTopsPence(year.restOfUkBands)).toEqual([754_000, 4_251_600]);
	});

	// GOV.UK's "Rates and thresholds for employers" for each year, read 11 December 2026, gives
	// the emergency codes as 1257L W1, 1257L M1 and 1257L X, so each reads with Scotland chosen
	it.for(TAX_YEARS)('should take 1257L as the emergency code in $label', (year) => {
		for (const text of ['1257L W1', '1257L M1', '1257L X']) {
			expect(readTaxCode(text, [year], true)).toMatchObject({
				success: true,
				data: { label: text }
			});
		}
	});

	// Each year offered has three rates outside Scotland, so D0 and D1 exist and D2 does not
	describe.for(TAX_YEARS)('D codes in $label', (year) => {
		it.for([CODE_D0, CODE_D1])('should hold $label', (taxCode) => {
			expect(checkTaxCodeForYear(taxCode, year, false)).toEqual({
				success: true,
				data: taxCode
			});
		});

		it('should not hold D2', () => {
			expect(checkTaxCodeForYear(CODE_D2, year, false)).toEqual({
				success: false,
				error: noSuchDCodeMessage(2, false)
			});
		});
	});

	// The Scottish Government's "Scottish Income Tax: rates and bands" for each year, and
	// GOV.UK's "Income Tax in Scotland" for 2025 to 2026 and 2026 to 2027, read 11 December
	// 2026, give each band's top as pay with the full allowance: the starter rate to £16,537,
	// the basic rate to £29,526, the intermediate rate to £43,662 and the higher rate to £75,000
	// in 2026 to 2027, and lower starter and basic tops in the two years before
	it.for<{ startYear: number; bandTopsOfPayPence: number[] }>([
		{ startYear: 2026, bandTopsOfPayPence: [1_653_700, 2_952_600, 4_366_200, 7_500_000] },
		{ startYear: 2025, bandTopsOfPayPence: [1_539_700, 2_749_100, 4_366_200, 7_500_000] },
		{ startYear: 2024, bandTopsOfPayPence: [1_487_600, 2_656_100, 4_366_200, 7_500_000] }
	])(
		'should end the Scottish bands below the advanced rate at the published pay in $startYear',
		({ startYear, bandTopsOfPayPence }) => {
			const year = must(TAX_YEARS.find((each) => each.startYear === startYear));
			expect(
				bandTopsPence(year.scottishBands)
					.slice(0, 4)
					.map((topPence) => year.personalAllowancePence + topPence)
			).toEqual(bandTopsOfPayPence);
		}
	);

	// The allowance reaches nil at £125,140, as above, which is where the Scottish top rate
	// starts in each year, so the whole taper falls in the advanced band, the one below the top
	it.for(TAX_YEARS)(
		'should end the personal allowance at the top of the Scottish advanced band in $label',
		(year) => {
			expect(bandTopsPence(year.scottishBands).at(-1)).toBe(
				year.taperThresholdPence + 2 * year.personalAllowancePence
			);
		}
	);

	// Appendix B of HMRC's Specification for PAYE Tax Table Routines v24.0, read 11 December
	// 2026, prints the cumulative annual tax at the top of each Scottish band, SK1 to SK5:
	// £753.73, £3,351.53, £6,320.09, £19,482.05 and £47,701.55 for 2026 to 2027; £537.13,
	// £2,955.93, £6,351.84, £19,513.80 and £47,733.30 for 2025 to 2026; and £438.14, £2,775.14,
	// £6,366.35, £19,528.31 and £47,747.81 for 2024 to 2025
	it.for<{ startYear: number; publishedTaxPence: number[] }>([
		{ startYear: 2026, publishedTaxPence: [75_373, 335_153, 632_009, 1_948_205, 4_770_155] },
		{ startYear: 2025, publishedTaxPence: [53_713, 295_593, 635_184, 1_951_380, 4_773_330] },
		{ startYear: 2024, publishedTaxPence: [43_814, 277_514, 636_635, 1_952_831, 4_774_781] }
	])(
		'should give the published tax at the top of each Scottish band in $startYear',
		({ startYear, publishedTaxPence }) => {
			const year = must(TAX_YEARS.find((each) => each.startYear === startYear));
			expect(taxAtBandTopsPence(year.scottishBands)).toEqual(publishedTaxPence);
		}
	);

	// Each year offered has four Scottish rates above the basic rate, so SD0 to SD3 exist and SD4
	// does not (GOV.UK's "Tax codes: what your tax code means", read 11 December 2026)
	describe.for(TAX_YEARS)('Scottish D codes in $label', (year) => {
		it.for([CODE_SD0, CODE_SD1, CODE_SD2, CODE_SD3])('should hold $label', (taxCode) => {
			expect(checkTaxCodeForYear(taxCode, year, true)).toEqual({ success: true, data: taxCode });
		});

		it('should not hold SD4', () => {
			expect(checkTaxCodeForYear(CODE_SD4, year, true)).toEqual({
				success: false,
				error: noSuchDCodeMessage(4, true)
			});
		});
	});

	// SBR charges the Scottish basic rate, the second Scottish band (G1 of Appendix B of the
	// specification), and relief at source claims it for every Scottish taxpayer, so the app
	// reads one basic rate for both: the two must be the same rate (Finance Act 2004, section
	// 192(1A))
	it.for(TAX_YEARS)(
		'should hold a Scottish basic rate equal to the basic rate outside Scotland in $label',
		(year) => {
			expect(year.scottishBands[SCOTTISH_BASIC_RATE_BAND_INDEX].rateBp).toBe(
				year.restOfUkBands[0].rateBp
			);
		}
	);

	it.for(TAX_YEARS)(
		'should hold NI thresholds for each pay frequency that follow from the annual figures in $label',
		(year) => {
			const thresholdsFromAnnual = Object.fromEntries(
				Object.entries(PERIOD_POUNDS_FROM_ANNUAL).map(([frequency, fromAnnual]) => [
					frequency,
					{
						primaryThresholdPence: fromAnnual(ANNUAL_PRIMARY_THRESHOLD_POUNDS) * PENCE_PER_POUND,
						upperEarningsLimitPence:
							fromAnnual(ANNUAL_UPPER_EARNINGS_LIMIT_POUNDS) * PENCE_PER_POUND
					}
				])
			);
			expect(year.nationalInsuranceThresholds).toEqual(thresholdsFromAnnual);
		}
	);

	// The Pensions Regulator's figures for a week and a month are the yearly figures ÷ 52 and ÷ 12
	// to the nearest pound: £10,000 ÷ 12 is £833.33, which gives £833. Its figures for two and four
	// weeks follow no one rule, so they are left out: £967 is a week's upper limit, and four weeks'
	// is £3,867, not £3,868
	it.for(TAX_YEARS)(
		'should hold weekly and monthly automatic enrolment figures that follow from the yearly figures in $label',
		(year) => {
			const { yearly, weekly, monthly } = year.pensionThresholds;
			const toPeriod = (periodsPerYear: number) =>
				Object.fromEntries(
					Object.entries(yearly).map(([figure, yearlyPence]) => [
						figure,
						Math.round(yearlyPence / PENCE_PER_POUND / periodsPerYear) * PENCE_PER_POUND
					])
				);
			expect({ weekly, monthly }).toEqual({ weekly: toPeriod(52), monthly: toPeriod(12) });
		}
	);

	// Regulation 44(1)(a) of the Education (Student Loans) (Repayment) Regulations 2009 sets one
	// rate for every undergraduate plan
	it.for(TAX_YEARS)('should repay every undergraduate plan at one rate in $label', (year) => {
		const rates = new Set(year.studentLoanPlans.map(({ rateBp }) => rateBp));
		expect(rates.size).toBe(1);
	});

	// The employer's least share is part of the least total (Pensions Act 2008, section 20(1))
	it.for(TAX_YEARS)(
		'should hold an employer minimum pension contribution no more than the total in $label',
		(year) => {
			expect(year.minimumEmployerPensionContributionBp).toBeLessThanOrEqual(
				year.minimumTotalPensionContributionBp
			);
		}
	);
});
