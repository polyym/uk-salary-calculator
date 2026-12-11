import type { PayFrequency, TaxBand } from '#lib/tax-years.ts';
import type { TaxCode } from './tax-code.ts';
import { describe, expect, it } from 'vitest';
import {
	isExtraPaydayFreeOfTax,
	overridingLimitPence,
	paydayTaxPence,
	taxablePayPence,
	taxOnBandsPence,
	taxOwedForYear
} from './income-tax.ts';

// The bands outside Scotland in 2024 to 2025, 2025 to 2026 and 2026 to 2027, written out
// so that these tests do not change when the year's data does
const BANDS: readonly TaxBand[] = [
	{ upToPence: 3_770_000, rateBp: 2000 },
	{ upToPence: 12_514_000, rateBp: 4000 },
	{ rateBp: 4500 }
];

// The Scottish bands in 2026 to 2027, written out for the same reason
const SCOTTISH_BANDS: readonly TaxBand[] = [
	{ upToPence: 396_700, rateBp: 1900 },
	{ upToPence: 1_695_600, rateBp: 2000 },
	{ upToPence: 3_109_200, rateBp: 2100 },
	{ upToPence: 6_243_000, rateBp: 4200 },
	{ upToPence: 12_514_000, rateBp: 4500 },
	{ rateBp: 4800 }
];

// Codes as readTaxCode reads them, written out so that these tests do not lean on it
const CODE_1257L: TaxCode = {
	kind: 'suffix',
	codeNumber: 1257,
	isCumulative: true,
	isWelsh: false,
	label: '1257L'
};
const CODE_1257L_W1: TaxCode = { ...CODE_1257L, isCumulative: false, label: '1257L W1' };
const CODE_431L: TaxCode = {
	kind: 'suffix',
	codeNumber: 431,
	isCumulative: true,
	isWelsh: false,
	label: '431L'
};
const CODE_C431L: TaxCode = { ...CODE_431L, isWelsh: true, label: 'C431L' };
const CODE_0T: TaxCode = {
	kind: 'suffix',
	codeNumber: 0,
	isCumulative: true,
	isWelsh: false,
	label: '0T'
};
const CODE_C0T_M1: TaxCode = { ...CODE_0T, isCumulative: false, isWelsh: true, label: 'C0T M1' };
const CODE_0T_W1: TaxCode = { ...CODE_0T, isCumulative: false, label: '0T W1' };
const CODE_K100: TaxCode = {
	kind: 'k',
	codeNumber: 100,
	isCumulative: true,
	isWelsh: false,
	label: 'K100'
};
const CODE_K100_M1: TaxCode = { ...CODE_K100, isCumulative: false, label: 'K100 M1' };
const CODE_K2000: TaxCode = {
	kind: 'k',
	codeNumber: 2000,
	isCumulative: true,
	isWelsh: false,
	label: 'K2000'
};
const CODE_BR: TaxCode = {
	kind: 'flat-rate',
	bandIndex: 0,
	isCumulative: true,
	isWelsh: false,
	label: 'BR'
};
const CODE_D0_M1: TaxCode = {
	kind: 'flat-rate',
	bandIndex: 1,
	isCumulative: false,
	isWelsh: false,
	label: 'D0 M1'
};
const CODE_D1_M1: TaxCode = { ...CODE_D0_M1, bandIndex: 2, label: 'D1 M1' };
const CODE_NT: TaxCode = { kind: 'no-tax', isCumulative: true, isWelsh: false, label: 'NT' };
// Scottish codes the same way: SBR is the second Scottish band, and SD0 to SD3 the four above
const CODE_S0T: TaxCode = { ...CODE_0T, label: 'S0T' };
const CODE_S0T_W1: TaxCode = { ...CODE_0T_W1, label: 'S0T W1' };
const CODE_S1257L: TaxCode = { ...CODE_1257L, label: 'S1257L' };
const CODE_S1257L_W1: TaxCode = { ...CODE_1257L_W1, label: 'S1257L W1' };
const CODE_SK100: TaxCode = { ...CODE_K100, label: 'SK100' };
const CODE_SK100_M1: TaxCode = { ...CODE_K100_M1, label: 'SK100 M1' };
const CODE_SBR: TaxCode = { ...CODE_BR, bandIndex: 1, label: 'SBR' };
const CODE_SD0_M1: TaxCode = { ...CODE_D0_M1, bandIndex: 2, label: 'SD0 M1' };
const CODE_SD1_M1: TaxCode = { ...CODE_D0_M1, bandIndex: 3, label: 'SD1 M1' };
const CODE_SD2_M1: TaxCode = { ...CODE_D0_M1, bandIndex: 4, label: 'SD2 M1' };
const CODE_SD3_M1: TaxCode = { ...CODE_D0_M1, bandIndex: 5, label: 'SD3 M1' };

// The allowance and income limit of the same three years, written out for the same reason
const YEAR = {
	personalAllowancePence: 1_257_000,
	taperThresholdPence: 10_000_000,
	restOfUkBands: BANDS,
	scottishBands: SCOTTISH_BANDS
};

describe('paydayTaxPence', () => {
	// HMRC's Tables B to D (April 2026), for use from 6 April 2026 and read 2 December 2026,
	// print tax to date for Examples 3, 5 and 6, with nothing deducted before. On code 0T the
	// pay to date is the taxable pay. Example 1 prints no tax, so its row follows paragraphs
	// 4.3 and 4.4 of HMRC's Specification for PAYE Tax Table Routines v24.0, read 2 December
	// 2026: £3,400 less £1,439.68 of free pay is £1,960.32, cut to £1,960 at 20%
	it.for<{
		example: number;
		taxCode: TaxCode;
		payFrequency: PayFrequency;
		tableNumber: number;
		payToDatePence: number;
		taxPence: number;
	}>([
		{
			example: 3,
			taxCode: CODE_431L,
			payFrequency: 'weekly',
			tableNumber: 11,
			payToDatePence: 203_000,
			taxPence: 22_320
		},
		{
			example: 5,
			taxCode: CODE_0T,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 2_030_000,
			taxPence: 560_666
		},
		{
			example: 6,
			taxCode: CODE_0T,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 4_921_400,
			taxPence: 1_754_730
		},
		{
			example: 1,
			taxCode: CODE_431L,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 340_000,
			taxPence: 39_200
		}
	])(
		'should take $taxPence pence on Example $example of Tables B to D',
		({ taxCode, payFrequency, tableNumber, payToDatePence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence: 0,
					taxCode,
					payFrequency,
					tableNumber,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// Worked by the same specification at month 1 on code 0T. The basic band ends at £37,700 ÷ 12 =
	// £3,141.6666, tested against £3,142, with £7,540 ÷ 12 = £628.3333 of tax at it. £3,142.00
	// stays at 20%. £3,142.01 goes over, but the formula uses £3,142: £628.3333 + £0.3334 × 40% =
	// £628.4666. The higher band ends at £125,140 ÷ 12 = £10,428.3333, tested against £10,429, with
	// £42,516 ÷ 12 = £3,543 of tax at it. £10,429.00 gives £628.3333 + £7,287.3334 × 40% =
	// £3,543.2666, and £10,429.01 gives £3,543 + £0.6667 × 45% = £3,543.3000
	it.for<{ payToDatePence: number; taxPence: number }>([
		{ payToDatePence: 314_200, taxPence: 62_840 },
		{ payToDatePence: 314_201, taxPence: 62_846 },
		{ payToDatePence: 1_042_900, taxPence: 354_326 },
		{ payToDatePence: 1_042_901, taxPence: 354_330 }
	])(
		'should take $taxPence pence on $payToDatePence pence at month 1 on code 0T',
		({ payToDatePence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence: 0,
					taxCode: CODE_0T,
					payFrequency: 'monthly',
					tableNumber: 1,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// Worked by the same specification on 1257L, whose free pay is £1,048.26 a month.
	// £3,000 a month leaves £1,951.74 a month, so month 1 takes £1,951 × 20% = £390.20, and
	// month 2 takes £3,903 × 20% less the £390.20 already deducted.
	// £4,166.67, a month of £50,000 a year, is over £3,142, the basic band's month 1 limit
	// rounded up to the pound, but its taxable pay of £3,118.41 is not, so it takes £3,118 ×
	// 20%. With nothing paid in month 2, £3,000 to date leaves £903.48, so £903 at 20% less
	// the £390.20 deducted is a refund of £209.60 (paragraph 4.5.1)
	it.for<{
		tableNumber: number;
		payToDatePence: number;
		taxDeductedPence: number;
		taxPence: number;
	}>([
		{ tableNumber: 2, payToDatePence: 600_000, taxDeductedPence: 39_020, taxPence: 39_040 },
		{ tableNumber: 1, payToDatePence: 416_667, taxDeductedPence: 0, taxPence: 62_360 },
		{ tableNumber: 2, payToDatePence: 300_000, taxDeductedPence: 39_020, taxPence: -20_960 }
	])(
		'should take $taxPence pence at month $tableNumber on 1257L with $payToDatePence pence to date and $taxDeductedPence deducted',
		({ tableNumber, payToDatePence, taxDeductedPence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence,
					taxCode: CODE_1257L,
					payFrequency: 'monthly',
					tableNumber,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// £35,000 a year paid weekly, two-weekly or four-weekly on 1257L. The first payday, £673.08,
	// £1,346.15 or £2,692.31, less £241.92, £483.84 or £967.68 of free pay on the week 1, 2 or 4
	// table, leaves £431.16, £862.31 and £1,724.63, taxed at 20% once cut. The payroll taxes the
	// extra payday, week 53, 54 or 56, alone on those tables (CWG2 2026 to 2027, read 2 December
	// 2026, paragraphs 1.7 and 1.13; spec paragraph 14.1), so these rows are its rows too
	it.for<{
		payFrequency: PayFrequency;
		tableNumber: number;
		payToDatePence: number;
		taxPence: number;
	}>([
		{ payFrequency: 'weekly', tableNumber: 1, payToDatePence: 67_308, taxPence: 8620 },
		{ payFrequency: 'two-weekly', tableNumber: 2, payToDatePence: 134_615, taxPence: 17_240 },
		{ payFrequency: 'four-weekly', tableNumber: 4, payToDatePence: 269_231, taxPence: 34_480 }
	])(
		'should take $taxPence pence on a first payday of $payToDatePence pence of $payFrequency pay on 1257L',
		({ payFrequency, tableNumber, payToDatePence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence: 0,
					taxCode: CODE_1257L,
					payFrequency,
					tableNumber,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// Worked by HMRC's Specification for PAYE Tax Table Routines v24.0, read 2 December 2026. Each
	// has nothing deducted before, so the tax due is tax to date. C431L: £3,400 less free pay of
	// £1,439.68 leaves £1,960.32, cut to £1,960, × 20% = £392.00, and C431L uses the same bands as
	// Example 1's 431L. Examples 2 and 4 of Tables B to D: BR takes 20% of £3,200 and £1,500. D0
	// and D1 take 40% and 45% of £5,000. 1257L W1: week 1 free pay of £241.92 leaves £0, and
	// £242.92 leaves £1.00, × 20% = £0.20. C0T M1 takes what 0T takes at the month 1 limit of
	// £10,429 in the table above. 0T W1: the basic band reaches £725, £1,450 and £2,900 at weeks 1,
	// 2 and 4, with £145, £290 and £580 of tax, and the higher band £2,406.5384, £4,813.0769 and
	// £9,626.1538, tested against £2,407, £4,814 and £9,627, with £817.6153, £1,635.2307 and
	// £3,270.4615 of tax: £726.00 gives £145 + £1 × 40% = £145.40, £2,407.00 gives £145 + £1,682 ×
	// 40% = £817.80, and £2,407.01 gives £817.6153 + (£2,407 less £2,406.5384) × 45% = £817.8230,
	// down to £817.82; the other two frequencies follow the same steps. K100 M1 adds £1,009 ÷ 12 =
	// £84.0833, up to £84.09, so £56.00 makes £140.09, cut to £140, × 20% = £28.00 due, before the
	// limit. NT takes nothing on any pay
	it.for<{
		taxCode: TaxCode;
		payFrequency: PayFrequency;
		tableNumber: number;
		payToDatePence: number;
		taxPence: number;
	}>([
		{
			taxCode: CODE_C431L,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 340_000,
			taxPence: 39_200
		},
		{
			taxCode: CODE_BR,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 320_000,
			taxPence: 64_000
		},
		{
			taxCode: CODE_BR,
			payFrequency: 'weekly',
			tableNumber: 11,
			payToDatePence: 150_000,
			taxPence: 30_000
		},
		{
			taxCode: CODE_D0_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_000,
			taxPence: 200_000
		},
		{
			taxCode: CODE_D1_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_000,
			taxPence: 225_000
		},
		{
			taxCode: CODE_1257L_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 24_192,
			taxPence: 0
		},
		{
			taxCode: CODE_1257L_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 24_292,
			taxPence: 20
		},
		{
			taxCode: CODE_C0T_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 1_042_900,
			taxPence: 354_326
		},
		{
			taxCode: CODE_C0T_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 1_042_901,
			taxPence: 354_330
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 72_500,
			taxPence: 14_500
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 72_600,
			taxPence: 14_540
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 240_700,
			taxPence: 81_780
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 240_701,
			taxPence: 81_782
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'two-weekly',
			tableNumber: 2,
			payToDatePence: 145_000,
			taxPence: 29_000
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'two-weekly',
			tableNumber: 2,
			payToDatePence: 145_100,
			taxPence: 29_040
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'two-weekly',
			tableNumber: 2,
			payToDatePence: 481_400,
			taxPence: 163_560
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'two-weekly',
			tableNumber: 2,
			payToDatePence: 481_401,
			taxPence: 163_564
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'four-weekly',
			tableNumber: 4,
			payToDatePence: 290_000,
			taxPence: 58_000
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'four-weekly',
			tableNumber: 4,
			payToDatePence: 290_100,
			taxPence: 58_040
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'four-weekly',
			tableNumber: 4,
			payToDatePence: 962_700,
			taxPence: 327_080
		},
		{
			taxCode: CODE_0T_W1,
			payFrequency: 'four-weekly',
			tableNumber: 4,
			payToDatePence: 962_701,
			taxPence: 327_084
		},
		{
			taxCode: CODE_K100_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 5600,
			taxPence: 2800
		},
		{
			taxCode: CODE_NT,
			payFrequency: 'monthly',
			tableNumber: 2,
			payToDatePence: 400_100,
			taxPence: 0
		}
	])(
		'should take $taxPence pence on $payToDatePence pence at $payFrequency table $tableNumber on $taxCode.label',
		({ taxCode, payFrequency, tableNumber, payToDatePence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence: 0,
					taxCode,
					payFrequency,
					tableNumber,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// Paydays with tax already deducted. K2000 monthly at £500.00 a month: 1999 is 3
	// blocks and 500, so £417.42 + 3 × £416.67 = £1,667.43 a month of additional pay. Month
	// 2: £1,000.00 + £3,334.86 = £4,334.86, cut to £4,334, × 20% = £866.80, less the £250.00
	// the limit let month 1 take, is £616.80. BR at £2,000.50 a month: month 1 takes
	// £2,000 × 20% = £400.00, and month 2 £4,001 × 20% = £800.20 less £400.00 = £400.20
	it.for<{
		taxCode: TaxCode;
		tableNumber: number;
		payToDatePence: number;
		taxDeductedPence: number;
		taxPence: number;
	}>([
		{
			taxCode: CODE_K2000,
			tableNumber: 2,
			payToDatePence: 100_000,
			taxDeductedPence: 25_000,
			taxPence: 61_680
		},
		{
			taxCode: CODE_BR,
			tableNumber: 1,
			payToDatePence: 200_050,
			taxDeductedPence: 0,
			taxPence: 40_000
		},
		{
			taxCode: CODE_BR,
			tableNumber: 2,
			payToDatePence: 400_100,
			taxDeductedPence: 40_000,
			taxPence: 40_020
		}
	])(
		'should take $taxPence pence at month $tableNumber on $taxCode.label with $taxDeductedPence deducted',
		({ taxCode, tableNumber, payToDatePence, taxDeductedPence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence,
					taxCode,
					payFrequency: 'monthly',
					tableNumber,
					bands: BANDS
				})
			).toBe(taxPence);
		}
	);

	// The Scottish bands, worked by the same specification, whose paragraph 1.3 keeps every rule
	// and changes only the figures, to those of Appendix B: limits of £3,967, £16,956, £31,092,
	// £62,430 and £125,140, with £753.73, £3,351.53, £6,320.09, £19,482.05 and £47,701.55 of tax
	// at them. On code S0T the pay is the taxable pay, and each limit is tried at the pound it
	// is tested against and just above.
	// Month 1 scales them to £330.5833, £1,413, £2,591, £5,202.50 and £10,428.3333, tested
	// against £331, £1,413, £2,591, £5,203 and £10,429, with £62.8108, £279.2941, £526.6741,
	// £1,623.5041 and £3,975.1291 of tax. £331.00 is all at 19%, £62.89. £332.00 gives £62.8108
	// + £1.4167 × 20% = £63.0941. £1,413.00 gives £62.8108 + £1,082.4167 × 20% = £279.2941, and
	// £1,414.00 gives £279.2941 + £1 × 21% = £279.5041. £2,591.00 gives £279.2941 + £1,178 × 21%
	// = £526.6741, and £2,592.00 gives £526.6741 + £1 × 42% = £527.0941. £5,203.00 gives
	// £526.6741 + £2,612 × 42% = £1,623.7141, and £5,203.01 goes over, on £5,203: £1,623.5041 +
	// £0.50 × 45% = £1,623.7291. £10,429.00 gives £1,623.5041 + £5,226.50 × 45% = £3,975.4291,
	// and £10,429.01 gives £3,975.1291 + £0.6667 × 48% = £3,975.4491.
	// Week 1 scales them to £76.2884, £326.0769, £597.9230, £1,200.5769 and £2,406.5384, tested
	// against £77, £327, £598, £1,201 and £2,407, with £14.4948, £64.4525, £121.5401, £374.6548
	// and £917.3375 of tax. £77.00 is all at 19%, £14.63. £78.00 gives £14.4948 + £1.7116 × 20%
	// = £14.8371. £327.00 gives £14.4948 + £250.7116 × 20% = £64.6371, and £327.01 gives
	// £64.4525 + £0.9231 × 21% = £64.6463. £598.00 gives £64.4525 + £271.9231 × 21% = £121.5563,
	// and £598.01 gives £121.5401 + £0.0770 × 42% = £121.5724. £1,201.00 gives £121.5401 +
	// £603.0770 × 42% = £374.8324, and £1,201.01 gives £374.6548 + £0.4231 × 45% = £374.8451.
	// £2,407.00 gives £374.6548 + £1,206.4231 × 45% = £917.5451, and £2,407.01 gives £917.3375
	// + £0.4616 × 48% = £917.5590
	it.for<{
		taxCode: TaxCode;
		payFrequency: PayFrequency;
		payToDatePence: number;
		taxPence: number;
	}>([
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 33_100, taxPence: 6289 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 33_200, taxPence: 6309 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 141_300, taxPence: 27_929 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 141_400, taxPence: 27_950 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 259_100, taxPence: 52_667 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 259_200, taxPence: 52_709 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 520_300, taxPence: 162_371 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 520_301, taxPence: 162_372 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 1_042_900, taxPence: 397_542 },
		{ taxCode: CODE_S0T, payFrequency: 'monthly', payToDatePence: 1_042_901, taxPence: 397_544 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 7700, taxPence: 1463 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 7800, taxPence: 1483 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 32_700, taxPence: 6463 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 32_701, taxPence: 6464 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 59_800, taxPence: 12_155 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 59_801, taxPence: 12_157 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 120_100, taxPence: 37_483 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 120_101, taxPence: 37_484 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 240_700, taxPence: 91_754 },
		{ taxCode: CODE_S0T_W1, payFrequency: 'weekly', payToDatePence: 240_701, taxPence: 91_755 }
	])(
		'should take $taxPence pence on $payToDatePence pence at the first $payFrequency table on $taxCode.label',
		({ taxCode, payFrequency, payToDatePence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence: 0,
					taxCode,
					payFrequency,
					tableNumber: 1,
					bands: SCOTTISH_BANDS
				})
			).toBe(taxPence);
		}
	);

	// Other Scottish codes, worked the same way. S1257L has the free pay of 1257L, £1,048.26 a
	// month. £3,000 a month leaves £1,951.74 in month 1: £279.2941 + (£1,951 less £1,413) × 21% =
	// £392.2741. Month 2 scales the basic limit to £2,826 with £558.5883 of tax, and £6,000 to
	// date leaves £3,903.48: £558.5883 + £1,077 × 21% = £784.7583, less the £392.27 deducted, is
	// £392.48. At month 12 the limits are the year's, and £60,000 to date leaves £47,420.88:
	// £6,320.09 + (£47,420 less £31,092) × 42% = £13,177.85.
	// SK100 adds £84.09 a month, as K100 does. SK100 M1 on £1,400.00 makes £1,484.09: £279.2941 +
	// £71 × 21% = £294.2041. SK100 at month 3 adds £252.27 to £4,000.00 to date, £4,252.27, with
	// the basic limit at £4,239 and £837.8825 of tax: £837.8825 + £13 × 21% = £840.6125.
	// SBR takes the Scottish basic rate, 20% and not the starter rate, on pay to date cut to the
	// pound: £3,200.55 to date at month 4 gives £640.00, less £480.00 deducted. SD0 to SD3 M1
	// take 21%, 42%, 45% and 48% of £5,000.99 cut to £5,000.
	// S1257L W1 takes week 1 free pay of £241.92 from £400.00, leaving £158.08: £14.4948 + (£158
	// less £76.2884) × 20% = £30.8371.
	// The extra payday is taxed alone on the first payday's table, as above. £35,000 a year
	// leaves £431.16 at week 1: £64.4525 + (£431 less £326.0769) × 21% = £86.4863. Week 2 leaves
	// £862.31, with the basic limit at £652.1538 and £128.9050 of tax: £128.9050 + £209.8462 ×
	// 21% = £172.9727. Week 4 leaves £1,724.63, with the basic limit at £1,304.3076 and £257.81
	// of tax: £257.81 + £419.6924 × 21% = £345.9454
	it.for<{
		taxCode: TaxCode;
		payFrequency: PayFrequency;
		tableNumber: number;
		payToDatePence: number;
		taxDeductedPence: number;
		taxPence: number;
	}>([
		{
			taxCode: CODE_S1257L,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 300_000,
			taxDeductedPence: 0,
			taxPence: 39_227
		},
		{
			taxCode: CODE_S1257L,
			payFrequency: 'monthly',
			tableNumber: 2,
			payToDatePence: 600_000,
			taxDeductedPence: 39_227,
			taxPence: 39_248
		},
		{
			taxCode: CODE_S1257L,
			payFrequency: 'monthly',
			tableNumber: 12,
			payToDatePence: 6_000_000,
			taxDeductedPence: 0,
			taxPence: 1_317_785
		},
		{
			taxCode: CODE_SK100_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 140_000,
			taxDeductedPence: 0,
			taxPence: 29_420
		},
		{
			taxCode: CODE_SK100,
			payFrequency: 'monthly',
			tableNumber: 3,
			payToDatePence: 400_000,
			taxDeductedPence: 0,
			taxPence: 84_061
		},
		{
			taxCode: CODE_SBR,
			payFrequency: 'monthly',
			tableNumber: 4,
			payToDatePence: 320_055,
			taxDeductedPence: 48_000,
			taxPence: 16_000
		},
		{
			taxCode: CODE_SD0_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_099,
			taxDeductedPence: 0,
			taxPence: 105_000
		},
		{
			taxCode: CODE_SD1_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_099,
			taxDeductedPence: 0,
			taxPence: 210_000
		},
		{
			taxCode: CODE_SD2_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_099,
			taxDeductedPence: 0,
			taxPence: 225_000
		},
		{
			taxCode: CODE_SD3_M1,
			payFrequency: 'monthly',
			tableNumber: 1,
			payToDatePence: 500_099,
			taxDeductedPence: 0,
			taxPence: 240_000
		},
		{
			taxCode: CODE_S1257L_W1,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 40_000,
			taxDeductedPence: 0,
			taxPence: 3083
		},
		{
			taxCode: CODE_S1257L,
			payFrequency: 'weekly',
			tableNumber: 1,
			payToDatePence: 67_308,
			taxDeductedPence: 0,
			taxPence: 8648
		},
		{
			taxCode: CODE_S1257L,
			payFrequency: 'two-weekly',
			tableNumber: 2,
			payToDatePence: 134_615,
			taxDeductedPence: 0,
			taxPence: 17_297
		},
		{
			taxCode: CODE_S1257L,
			payFrequency: 'four-weekly',
			tableNumber: 4,
			payToDatePence: 269_231,
			taxDeductedPence: 0,
			taxPence: 34_594
		}
	])(
		'should take $taxPence pence on $payToDatePence pence at $payFrequency table $tableNumber on $taxCode.label with $taxDeductedPence deducted',
		({ taxCode, payFrequency, tableNumber, payToDatePence, taxDeductedPence, taxPence }) => {
			expect(
				paydayTaxPence({
					payToDatePence,
					taxDeductedPence,
					taxCode,
					payFrequency,
					tableNumber,
					bands: SCOTTISH_BANDS
				})
			).toBe(taxPence);
		}
	);
});

describe('overridingLimitPence', () => {
	// Half the payday's pay, rounded down to the penny: £55.99 gives £27.995, down to £27.99. No
	// pay gives no limit
	it.for<{ payForTaxPence: number; limitPence: number }>([
		{ payForTaxPence: 5599, limitPence: 2799 },
		{ payForTaxPence: 0, limitPence: 0 }
	])(
		'should let $payForTaxPence pence of pay take at most $limitPence pence',
		({ payForTaxPence, limitPence }) => {
			expect(overridingLimitPence(payForTaxPence)).toBe(limitPence);
		}
	);
});

describe('isExtraPaydayFreeOfTax', () => {
	// CWG2 2026 to 2027 paragraph 1.13.1: on a cumulative suffix code the extra payday takes no
	// tax when free pay to date at week 52, 52 × £241.92 = £12,579.84 on 1257L, is at least the
	// year's pay. 53 weekly paydays of £237.35, £12,579.55, are free, £12,579.84 is free and
	// £12,579.85 is not. The test is for a cumulative suffix code only, so K100 and 1257L W1 at
	// £12,579.84 are not free
	it.for<{ taxCode: TaxCode; yearPayForTaxPence: number; isFree: boolean }>([
		{ taxCode: CODE_1257L, yearPayForTaxPence: 1_257_955, isFree: true },
		{ taxCode: CODE_1257L, yearPayForTaxPence: 1_257_984, isFree: true },
		{ taxCode: CODE_1257L, yearPayForTaxPence: 1_257_985, isFree: false },
		{ taxCode: CODE_K100, yearPayForTaxPence: 1_257_984, isFree: false },
		{ taxCode: CODE_1257L_W1, yearPayForTaxPence: 1_257_984, isFree: false }
	])(
		'should give $isFree on $taxCode.label for a year of $yearPayForTaxPence pence',
		({ taxCode, yearPayForTaxPence, isFree }) => {
			expect(isExtraPaydayFreeOfTax(yearPayForTaxPence, taxCode)).toBe(isFree);
		}
	);
});

describe('taxablePayPence', () => {
	// At month 1, £2,500.00 less 1257L's £1,048.26 is £1,451.74. Free pay above the pay gives
	// £0.00. K100 M1 adds £84.09 to £56.00, giving £140.09. BR and NT give the whole pay
	it.for<{ taxCode: TaxCode; payForTaxPence: number; taxablePence: number }>([
		{ taxCode: CODE_1257L, payForTaxPence: 250_000, taxablePence: 145_174 },
		{ taxCode: CODE_1257L, payForTaxPence: 100_000, taxablePence: 0 },
		{ taxCode: CODE_K100_M1, payForTaxPence: 5600, taxablePence: 14_009 },
		{ taxCode: CODE_BR, payForTaxPence: 250_000, taxablePence: 250_000 },
		{ taxCode: CODE_NT, payForTaxPence: 250_000, taxablePence: 250_000 }
	])(
		'should show $taxablePence pence of $payForTaxPence pence on $taxCode.label',
		({ taxCode, payForTaxPence, taxablePence }) => {
			expect(
				taxablePayPence({ payForTaxPence, taxCode, payFrequency: 'monthly', tableNumber: 1 })
			).toBe(taxablePence);
		}
	);
});

describe('taxOwedForYear', () => {
	// Worked by sections 23 and 35 of the Income Tax Act 2007, read 1 December 2026: net
	// income less the allowance, kept in pence, taxed at 20%, 40% and 45% on the bands above
	// and rounded down to the penny once. £7,540 and £42,516, the tax at the top of each band,
	// are Appendix A of HMRC's Specification for PAYE Tax Table Routines v24.0, read 1 and 2
	// December 2026. £12,570.01 leaves 1p of taxable income, whose 0.2p of tax rounds down to
	// nothing. £28,444.80 keeps its 80p, where cutting to whole pounds gives £3,174.80. At
	// £100,001 the 50p cut leaves £12,569.50, which rounds up to £12,570, and £100,003 gives
	// £27,433.80 without the round-up. £111,000 owes £600.00 more than £110,000: £400 at 40% on
	// the extra £1,000 and £200 at 40% on the £500 of allowance it removes. £125,141 is £42,516
	// plus £1 at 45%. With no pension, adjusted net income is net income
	it.for([
		{
			netIncomePence: 0,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 0,
			taxPence: 0
		},
		{
			netIncomePence: 1_257_000,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 0,
			taxPence: 0
		},
		{
			netIncomePence: 1_257_001,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 1,
			taxPence: 0
		},
		{
			netIncomePence: 2_844_480,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 1_587_480,
			taxPence: 317_496
		},
		{
			netIncomePence: 5_027_000,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 3_770_000,
			taxPence: 754_000
		},
		{
			netIncomePence: 5_027_100,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 3_770_100,
			taxPence: 754_040
		},
		{
			netIncomePence: 10_000_000,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 8_743_000,
			taxPence: 2_743_200
		},
		{
			netIncomePence: 10_000_100,
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 8_743_100,
			taxPence: 2_743_240
		},
		{
			netIncomePence: 10_000_300,
			personalAllowancePence: 1_256_900,
			taxableIncomePence: 8_743_400,
			taxPence: 2_743_360
		},
		{
			netIncomePence: 11_000_000,
			personalAllowancePence: 757_000,
			taxableIncomePence: 10_243_000,
			taxPence: 3_343_200
		},
		{
			netIncomePence: 11_100_000,
			personalAllowancePence: 707_000,
			taxableIncomePence: 10_393_000,
			taxPence: 3_403_200
		},
		{
			netIncomePence: 12_514_000,
			personalAllowancePence: 0,
			taxableIncomePence: 12_514_000,
			taxPence: 4_251_600
		},
		{
			netIncomePence: 12_514_100,
			personalAllowancePence: 0,
			taxableIncomePence: 12_514_100,
			taxPence: 4_251_645
		}
	])(
		'should owe $taxPence pence on $netIncomePence pence of net income',
		({ netIncomePence, personalAllowancePence, taxableIncomePence, taxPence }) => {
			expect(
				taxOwedForYear({ netIncomePence, adjustedNetIncomePence: netIncomePence }, YEAR, false)
			).toMatchObject({
				personalAllowancePence,
				taxableIncomePence,
				taxPence
			});
		}
	);

	// The same working for a Scottish taxpayer, at 19%, 20%, 21%, 42%, 45% and 48% on the
	// Scottish bands, with the same allowance and taper. The tax at the top of each band,
	// £753.73, £3,351.53, £6,320.09, £19,482.05 and £47,701.55, is Appendix B of the same
	// specification, read 11 December 2026, and £1 over each adds £1 at the next rate. At
	// £100,000 the taxable income of £87,430 is £25,000 into the advanced band: £19,482.05 +
	// £11,250.00. £111,000 owes £675.00 more than £110,000: £450 at 45% on the extra £1,000 and
	// £225 at 45% on the £500 of allowance it removes
	it.for([
		{ netIncomePence: 1_257_001, personalAllowancePence: 1_257_000, taxPence: 0 },
		{ netIncomePence: 1_653_700, personalAllowancePence: 1_257_000, taxPence: 75_373 },
		{ netIncomePence: 1_653_800, personalAllowancePence: 1_257_000, taxPence: 75_393 },
		{ netIncomePence: 2_952_600, personalAllowancePence: 1_257_000, taxPence: 335_153 },
		{ netIncomePence: 2_952_700, personalAllowancePence: 1_257_000, taxPence: 335_174 },
		{ netIncomePence: 4_366_200, personalAllowancePence: 1_257_000, taxPence: 632_009 },
		{ netIncomePence: 4_366_300, personalAllowancePence: 1_257_000, taxPence: 632_051 },
		{ netIncomePence: 7_500_000, personalAllowancePence: 1_257_000, taxPence: 1_948_205 },
		{ netIncomePence: 7_500_100, personalAllowancePence: 1_257_000, taxPence: 1_948_250 },
		{ netIncomePence: 10_000_000, personalAllowancePence: 1_257_000, taxPence: 3_073_205 },
		{ netIncomePence: 11_000_000, personalAllowancePence: 757_000, taxPence: 3_748_205 },
		{ netIncomePence: 11_100_000, personalAllowancePence: 707_000, taxPence: 3_815_705 },
		{ netIncomePence: 12_514_000, personalAllowancePence: 0, taxPence: 4_770_155 },
		{ netIncomePence: 12_514_100, personalAllowancePence: 0, taxPence: 4_770_203 }
	])(
		'should owe $taxPence pence on $netIncomePence pence of net income in Scotland',
		({ netIncomePence, personalAllowancePence, taxPence }) => {
			expect(
				taxOwedForYear({ netIncomePence, adjustedNetIncomePence: netIncomePence }, YEAR, true)
			).toMatchObject({ personalAllowancePence, taxPence });
		}
	);

	// The same working, split by rate. Taxable income at a band's limit stays in that band,
	// so £50,270 and £125,140 have no row at the next rate. A penny past the allowance or
	// the basic band's limit gives a row of 1p, with its 0.2p or 0.4p of tax rounded down to
	// nothing. £110,000.04, a year of twelve £9,166.67 payslips, keeps the allowance at
	// £7,570 by the round-up, and its 40% row holds the part penny: £64,730.04 × 40% =
	// £25,892.016 (worked by hand)
	it.for<{
		netIncomePence: number;
		bands: { rateBp: number; taxableIncomePence: number; taxPence: number }[];
	}>([
		{ netIncomePence: 0, bands: [] },
		{ netIncomePence: 1_257_001, bands: [{ rateBp: 2000, taxableIncomePence: 1, taxPence: 0 }] },
		{
			netIncomePence: 5_027_000,
			bands: [{ rateBp: 2000, taxableIncomePence: 3_770_000, taxPence: 754_000 }]
		},
		{
			netIncomePence: 5_027_001,
			bands: [
				{ rateBp: 2000, taxableIncomePence: 3_770_000, taxPence: 754_000 },
				{ rateBp: 4000, taxableIncomePence: 1, taxPence: 0 }
			]
		},
		{
			netIncomePence: 11_000_004,
			bands: [
				{ rateBp: 2000, taxableIncomePence: 3_770_000, taxPence: 754_000 },
				{ rateBp: 4000, taxableIncomePence: 6_473_004, taxPence: 2_589_201 }
			]
		},
		{
			netIncomePence: 12_514_000,
			bands: [
				{ rateBp: 2000, taxableIncomePence: 3_770_000, taxPence: 754_000 },
				{ rateBp: 4000, taxableIncomePence: 8_744_000, taxPence: 3_497_600 }
			]
		},
		{
			netIncomePence: 12_514_100,
			bands: [
				{ rateBp: 2000, taxableIncomePence: 3_770_000, taxPence: 754_000 },
				{ rateBp: 4000, taxableIncomePence: 8_744_000, taxPence: 3_497_600 },
				{ rateBp: 4500, taxableIncomePence: 100, taxPence: 45 }
			]
		}
	])(
		'should give rows by rate on $netIncomePence pence of net income',
		({ netIncomePence, bands }) => {
			expect(
				taxOwedForYear({ netIncomePence, adjustedNetIncomePence: netIncomePence }, YEAR, false)
					.bands
			).toEqual(bands);
		}
	);

	// A Scottish taxpayer's rows, one for each of the six rates reached. A penny past the
	// starter band gives a row of 1p at 20%. £125,141 has no allowance and fills five bands:
	// £3,967 at 19%, £12,989 at 20%, £14,136 at 21%, £31,338 at 42% and £62,710 at 45%, then £1
	// at 48%
	it.for<{
		netIncomePence: number;
		bands: { rateBp: number; taxableIncomePence: number; taxPence: number }[];
	}>([
		{
			netIncomePence: 1_653_701,
			bands: [
				{ rateBp: 1900, taxableIncomePence: 396_700, taxPence: 75_373 },
				{ rateBp: 2000, taxableIncomePence: 1, taxPence: 0 }
			]
		},
		{
			netIncomePence: 12_514_100,
			bands: [
				{ rateBp: 1900, taxableIncomePence: 396_700, taxPence: 75_373 },
				{ rateBp: 2000, taxableIncomePence: 1_298_900, taxPence: 259_780 },
				{ rateBp: 2100, taxableIncomePence: 1_413_600, taxPence: 296_856 },
				{ rateBp: 4200, taxableIncomePence: 3_133_800, taxPence: 1_316_196 },
				{ rateBp: 4500, taxableIncomePence: 6_271_000, taxPence: 2_821_950 },
				{ rateBp: 4800, taxableIncomePence: 100, taxPence: 48 }
			]
		}
	])(
		'should give rows by Scottish rate on $netIncomePence pence of net income',
		({ netIncomePence, bands }) => {
			expect(
				taxOwedForYear({ netIncomePence, adjustedNetIncomePence: netIncomePence }, YEAR, true).bands
			).toEqual(bands);
		}
	);

	// A relief at source pension lowers the two incomes apart: the taper reads adjusted net
	// income and the bands net income. Worked by hand, on twelve monthly payslips. 5% of
	// qualifying earnings on £35,000.04 is 12 × £119.83, so adjusted net income is £33,562.08,
	// while net income stays £35,000.04, and £22,430.04 at 20% is £4,486.00. 10% of gross pay on
	// £110,000.04 is £11,000.04, so adjusted net income of £99,000.00 keeps the whole £12,570,
	// where net income alone would cut it to £7,570, and taxable income is £97,430.04:
	// £7,540.00 plus £59,730.04 at 40%, £23,892.016, gives £31,432.01
	it.for([
		{
			row: '5% of qualifying earnings on £35,000',
			netIncomePence: 3_500_004,
			adjustedNetIncomePence: 3_356_208,
			taxableIncomePence: 2_243_004,
			taxPence: 448_600
		},
		{
			row: '10% of gross pay on £110,000',
			netIncomePence: 11_000_004,
			adjustedNetIncomePence: 9_900_000,
			taxableIncomePence: 9_743_004,
			taxPence: 3_143_201
		}
	])(
		'should take the allowance from adjusted net income with relief at source of $row',
		({ netIncomePence, adjustedNetIncomePence, taxableIncomePence, taxPence }) => {
			expect(taxOwedForYear({ netIncomePence, adjustedNetIncomePence }, YEAR, false)).toMatchObject(
				{
					personalAllowancePence: 1_257_000,
					taxableIncomePence,
					taxPence
				}
			);
		}
	);

	// Made-up figures, unlike the years offered, so that a hard-coded year fails. Both rows
	// hold part pennies, 4p at 20% and 2p at 40% each giving 0.8p, rounded down to nothing.
	// Rounding their 1.6p once would give a total of 1p that the rows do not add up to
	it('should round each row down and add them up with the figures it is given', () => {
		expect(
			taxOwedForYear(
				{ netIncomePence: 1_000_006, adjustedNetIncomePence: 1_000_006 },
				{
					personalAllowancePence: 1_000_000,
					taperThresholdPence: 5_000_000,
					restOfUkBands: [{ upToPence: 4, rateBp: 2000 }, { rateBp: 4000 }],
					scottishBands: SCOTTISH_BANDS
				},
				false
			)
		).toEqual({
			personalAllowancePence: 1_000_000,
			taxableIncomePence: 6,
			bands: [
				{ rateBp: 2000, taxableIncomePence: 4, taxPence: 0 },
				{ rateBp: 4000, taxableIncomePence: 2, taxPence: 0 }
			],
			taxPence: 0
		});
	});

	// Every £10.09 from £0 to £150,000, a step that lands on odd pence, on each nation's bands.
	// Rows add up to the taxable income and the tax, none is empty, and the tax never falls as
	// net income rises
	it.for<{ nation: string; isScottish: boolean }>([
		{ nation: 'outside Scotland', isScottish: false },
		{ nation: 'in Scotland', isScottish: true }
	])('should hold every invariant across a sweep of net incomes $nation', ({ isScottish }) => {
		const failures: number[] = [];
		let previousTaxPence = 0;
		for (let netIncomePence = 0; netIncomePence <= 15_000_000; netIncomePence += 1009) {
			const { taxableIncomePence, bands, taxPence } = taxOwedForYear(
				{ netIncomePence, adjustedNetIncomePence: netIncomePence },
				YEAR,
				isScottish
			);
			let rowsIncomePence = 0;
			let rowsTaxPence = 0;
			for (const row of bands) {
				rowsIncomePence += row.taxableIncomePence;
				rowsTaxPence += row.taxPence;
				if (row.taxableIncomePence <= 0) {
					failures.push(netIncomePence);
				}
			}
			if (
				rowsIncomePence !== taxableIncomePence ||
				rowsTaxPence !== taxPence ||
				taxPence < previousTaxPence
			) {
				failures.push(netIncomePence);
			}
			previousTaxPence = taxPence;
		}
		expect(failures).toEqual([]);
	});
});

describe('taxOnBandsPence', () => {
	// Worked by hand on £97,430.04 of taxable income, from £110,000.04 with relief at source of
	// 10% of gross pay. On the year's bands £37,700 at 20% is £7,540.00 and £59,730.04 at 40% is
	// £23,892.016, so £31,432.01. With both limits raised by the £11,000.04 of contributions,
	// £48,700.04 at 20% is £9,740.008 and £48,730.00 at 40% is £19,492.00, so £29,232.00.
	// Taxable income at a limit stays in that band, so £37,700 is all at 20%
	const raisedBands: readonly TaxBand[] = [
		{ upToPence: 4_870_004, rateBp: 2000 },
		{ upToPence: 13_614_004, rateBp: 4000 },
		{ rateBp: 4500 }
	];
	it.for([
		{ name: 'no taxable income', taxableIncomePence: 0, bands: BANDS, taxPence: 0 },
		{ name: 'the basic limit', taxableIncomePence: 3_770_000, bands: BANDS, taxPence: 754_000 },
		{ name: '£97,430.04', taxableIncomePence: 9_743_004, bands: BANDS, taxPence: 3_143_201 },
		{
			name: '£97,430.04 on raised limits',
			taxableIncomePence: 9_743_004,
			bands: raisedBands,
			taxPence: 2_923_200
		},
		// Six Scottish bands: £47,701.55 at £125,140, Appendix B's figure, and £1 at 48%
		{
			name: '£125,141 on the Scottish bands',
			taxableIncomePence: 12_514_100,
			bands: SCOTTISH_BANDS,
			taxPence: 4_770_203
		}
	])('should tax $name to $taxPence pence', ({ taxableIncomePence, bands, taxPence }) => {
		expect(taxOnBandsPence(taxableIncomePence, bands)).toBe(taxPence);
	});

	// Made-up bands with a limit in pence. £1.03 at 20% is 20.6p and £1.04 at 40% is 41.6p:
	// rounded once they make 62p, where rounding each row down would give 20p and 41p, 61p
	it('should round down once on the total, not on each band', () => {
		expect(taxOnBandsPence(207, [{ upToPence: 103, rateBp: 2000 }, { rateBp: 4000 }])).toBe(62);
	});
});
