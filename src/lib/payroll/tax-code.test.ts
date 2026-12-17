import type { PayFrequency, TaxBand } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	noSuchDCodeMessage,
	TAX_CODE_LETTER_O_MESSAGE,
	TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE,
	TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE,
	taxCodeFormatMessage,
	taxCodeLetterMissingMessage
} from '#lib/errors.ts';
import { LONG_DIGITS_TEXT, LONG_INPUT_TIMEOUT_MS, LONG_LETTERS_TEXT } from '#lib/testing.ts';
import {
	allowanceGoneAtPence,
	checkTaxCodeForYear,
	flatRateCodes,
	freePayToDatePence,
	isOnScottishBands,
	personalAllowanceAfterTaperPence,
	readTaxCode,
	taxCodeFromAllowance,
	twoJobsTaxCodes,
	type TaxCode
} from './tax-code.ts';

// The 2026 to 2027 allowance and income limit, written out so that these tests do not
// change when the year's data does
const ALLOWANCE_AND_LIMIT = { personalAllowancePence: 1_257_000, taperThresholdPence: 10_000_000 };

// The 2026 to 2027 bands, three rates as each year offered has, then made-up bands of two
// rates and one, written out so that the D code check is tested on the bands it is given
// and not on tax-years.ts
const THREE_BANDS: readonly TaxBand[] = [
	{ upToPence: 3_770_000, rateBp: 2000 },
	{ upToPence: 12_514_000, rateBp: 4000 },
	{ rateBp: 4500 }
];
const TWO_BANDS: readonly TaxBand[] = [{ upToPence: 3_770_000, rateBp: 2000 }, { rateBp: 4000 }];
const ONE_BAND: readonly TaxBand[] = [{ rateBp: 2000 }];
// The 2026 to 2027 Scottish bands, six rates as each year offered has, then made-up bands
// without the top rate, written out for the same reason
const SCOTTISH_BANDS: readonly TaxBand[] = [
	{ upToPence: 396_700, rateBp: 1900 },
	{ upToPence: 1_695_600, rateBp: 2000 },
	{ upToPence: 3_109_200, rateBp: 2100 },
	{ upToPence: 6_243_000, rateBp: 4200 },
	{ upToPence: 12_514_000, rateBp: 4500 },
	{ rateBp: 4800 }
];
const FIVE_SCOTTISH_BANDS: readonly TaxBand[] = [
	{ upToPence: 396_700, rateBp: 1900 },
	{ upToPence: 1_695_600, rateBp: 2000 },
	{ upToPence: 3_109_200, rateBp: 2100 },
	{ upToPence: 6_243_000, rateBp: 4200 },
	{ rateBp: 4500 }
];
const THREE_RATE_YEAR = {
	personalAllowancePence: 1_257_000,
	restOfUkBands: THREE_BANDS,
	scottishBands: SCOTTISH_BANDS
};
const TWO_RATE_YEAR = { ...THREE_RATE_YEAR, restOfUkBands: TWO_BANDS };
// A made-up year with an allowance of £13,000, whose standard code is 1300L
const HIGHER_ALLOWANCE_YEAR = { ...THREE_RATE_YEAR, personalAllowancePence: 1_300_000 };

// Codes as readTaxCode reads them, written out so that the check is tested on its own
const CODE_BR: TaxCode = {
	kind: 'flat-rate',
	bandIndex: 0,
	isCumulative: true,
	isWelsh: false,
	label: 'BR'
};
const CODE_D0: TaxCode = { ...CODE_BR, bandIndex: 1, label: 'D0' };
const CODE_D1: TaxCode = { ...CODE_BR, bandIndex: 2, label: 'D1' };
const CODE_CD1_M1: TaxCode = { ...CODE_D1, isCumulative: false, isWelsh: true, label: 'CD1 M1' };
const CODE_D2: TaxCode = { ...CODE_BR, bandIndex: 3, label: 'D2' };
const CODE_CD2: TaxCode = { ...CODE_D2, isWelsh: true, label: 'CD2' };
const CODE_D9: TaxCode = { ...CODE_BR, bandIndex: 10, label: 'D9' };
const CODE_K475: TaxCode = {
	kind: 'k',
	codeNumber: 475,
	isCumulative: true,
	isWelsh: false,
	label: 'K475'
};
const CODE_1257L: TaxCode = {
	kind: 'suffix',
	codeNumber: 1257,
	isCumulative: true,
	isWelsh: false,
	label: '1257L'
};
const CODE_NT: TaxCode = { kind: 'no-tax', isCumulative: true, isWelsh: false, label: 'NT' };
// Scottish codes: SBR is the second band, above the starter rate, and SD0 the third
const CODE_SBR: TaxCode = { ...CODE_BR, bandIndex: 1, label: 'SBR' };
const CODE_SD0: TaxCode = { ...CODE_BR, bandIndex: 2, label: 'SD0' };
const CODE_SD3: TaxCode = { ...CODE_BR, bandIndex: 5, label: 'SD3' };
const CODE_SD4: TaxCode = { ...CODE_BR, bandIndex: 6, label: 'SD4' };

describe('readTaxCode', () => {
	// Spaces go, letters become capitals, a trailing NONCUM reads as X, and the label puts a space
	// before W1, M1 or X, as GOV.UK writes 1257L W1. C marks Welsh rates. 0T is the only code
	// numbered 0. BR is the first band, D0 the second and D1 the third, a D digit plus one
	// (paragraphs 6.4 and 10.1 of HMRC's Specification for PAYE Tax Table Routines v24.0)
	it.for<{ text: string; taxCode: TaxCode }>([
		{
			text: '1257l',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: true,
				isWelsh: false,
				label: '1257L'
			}
		},
		{
			text: 'c1257l',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: true,
				isWelsh: true,
				label: 'C1257L'
			}
		},
		{
			text: '1257L W1',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: false,
				isWelsh: false,
				label: '1257L W1'
			}
		},
		{
			text: '1257L noncum',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: false,
				isWelsh: false,
				label: '1257L X'
			}
		},
		{
			text: '1383M',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1383,
				isCumulative: true,
				isWelsh: false,
				label: '1383M'
			}
		},
		{
			text: '1131N',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1131,
				isCumulative: true,
				isWelsh: false,
				label: '1131N'
			}
		},
		{
			text: '757T',
			taxCode: {
				kind: 'suffix',
				codeNumber: 757,
				isCumulative: true,
				isWelsh: false,
				label: '757T'
			}
		},
		{
			text: '1T',
			taxCode: { kind: 'suffix', codeNumber: 1, isCumulative: true, isWelsh: false, label: '1T' }
		},
		{
			text: '999999T',
			taxCode: {
				kind: 'suffix',
				codeNumber: 999_999,
				isCumulative: true,
				isWelsh: false,
				label: '999999T'
			}
		},
		{
			text: '0T',
			taxCode: { kind: 'suffix', codeNumber: 0, isCumulative: true, isWelsh: false, label: '0T' }
		},
		{
			text: 'C0T',
			taxCode: { kind: 'suffix', codeNumber: 0, isCumulative: true, isWelsh: true, label: 'C0T' }
		},
		{
			text: '0T M1',
			taxCode: {
				kind: 'suffix',
				codeNumber: 0,
				isCumulative: false,
				isWelsh: false,
				label: '0T M1'
			}
		},
		{
			text: 'K1',
			taxCode: { kind: 'k', codeNumber: 1, isCumulative: true, isWelsh: false, label: 'K1' }
		},
		{
			text: 'K9999',
			taxCode: { kind: 'k', codeNumber: 9999, isCumulative: true, isWelsh: false, label: 'K9999' }
		},
		{
			text: 'CK475 W1',
			taxCode: { kind: 'k', codeNumber: 475, isCumulative: false, isWelsh: true, label: 'CK475 W1' }
		},
		{
			text: 'BR',
			taxCode: { kind: 'flat-rate', bandIndex: 0, isCumulative: true, isWelsh: false, label: 'BR' }
		},
		{
			text: 'CBR',
			taxCode: { kind: 'flat-rate', bandIndex: 0, isCumulative: true, isWelsh: true, label: 'CBR' }
		},
		{
			text: 'BR X',
			taxCode: {
				kind: 'flat-rate',
				bandIndex: 0,
				isCumulative: false,
				isWelsh: false,
				label: 'BR X'
			}
		},
		{
			text: 'D0',
			taxCode: { kind: 'flat-rate', bandIndex: 1, isCumulative: true, isWelsh: false, label: 'D0' }
		},
		{
			text: 'D1',
			taxCode: { kind: 'flat-rate', bandIndex: 2, isCumulative: true, isWelsh: false, label: 'D1' }
		},
		{
			text: 'CD1',
			taxCode: { kind: 'flat-rate', bandIndex: 2, isCumulative: true, isWelsh: true, label: 'CD1' }
		},
		{
			text: 'D0 M1',
			taxCode: {
				kind: 'flat-rate',
				bandIndex: 1,
				isCumulative: false,
				isWelsh: false,
				label: 'D0 M1'
			}
		},
		{
			text: 'NT',
			taxCode: { kind: 'no-tax', isCumulative: true, isWelsh: false, label: 'NT' }
		},
		{
			text: 'NT W1',
			taxCode: { kind: 'no-tax', isCumulative: false, isWelsh: false, label: 'NT W1' }
		}
	])('should read $text as $taxCode.label', ({ text, taxCode }) => {
		expect(readTaxCode(text, [THREE_RATE_YEAR], false)).toEqual({ success: true, data: taxCode });
	});

	// With Scotland chosen. S marks Scottish rates and is not Welsh. SBR is the Scottish basic
	// rate, the second band, and SD0 to SD3 the four above it, a D digit plus two (paragraphs
	// 5.4, 6.4 and 10.1 and G1 of Appendix B of HMRC's Specification for PAYE Tax Table Routines
	// v24.0; GOV.UK's "Tax codes: what your tax code means", read 11 December 2026). S0T and SK
	// codes exist (paragraph 4.3.1), and NT has no S form, so it reads as it is (paragraph 7.1)
	it.for<{ text: string; taxCode: TaxCode }>([
		{
			text: 's1257l',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: true,
				isWelsh: false,
				label: 'S1257L'
			}
		},
		{
			text: 's1257l m1',
			taxCode: {
				kind: 'suffix',
				codeNumber: 1257,
				isCumulative: false,
				isWelsh: false,
				label: 'S1257L M1'
			}
		},
		{
			text: 'S0T',
			taxCode: { kind: 'suffix', codeNumber: 0, isCumulative: true, isWelsh: false, label: 'S0T' }
		},
		{
			text: 'SK100',
			taxCode: { kind: 'k', codeNumber: 100, isCumulative: true, isWelsh: false, label: 'SK100' }
		},
		{
			text: 'SBR',
			taxCode: { kind: 'flat-rate', bandIndex: 1, isCumulative: true, isWelsh: false, label: 'SBR' }
		},
		{
			text: 'SD0',
			taxCode: { kind: 'flat-rate', bandIndex: 2, isCumulative: true, isWelsh: false, label: 'SD0' }
		},
		{
			text: 'SD3 W1',
			taxCode: {
				kind: 'flat-rate',
				bandIndex: 5,
				isCumulative: false,
				isWelsh: false,
				label: 'SD3 W1'
			}
		},
		{
			text: 'NT',
			taxCode: { kind: 'no-tax', isCumulative: true, isWelsh: false, label: 'NT' }
		}
	])('should read $text as $taxCode.label with Scotland chosen', ({ text, taxCode }) => {
		expect(readTaxCode(text, [THREE_RATE_YEAR], true)).toEqual({ success: true, data: taxCode });
	});

	// There is one emergency code for the whole UK and it never takes an S (paragraph 12.1 of
	// HMRC's Specification for PAYE Tax Table Routines v24.0, read 11 December 2026): the year's
	// standard code, 1257L for an allowance of £12,570, followed by W1, M1 or X (GOV.UK's "Rates
	// and thresholds for employers 2026 to 2027", read the same day). So it reads with Scotland
	// chosen, in every spelling the pattern takes
	it.for<{ text: string; label: string }>([
		{ text: '1257L W1', label: '1257L W1' },
		{ text: '1257L M1', label: '1257L M1' },
		{ text: '1257L X', label: '1257L X' },
		{ text: '1257lm1', label: '1257L M1' },
		{ text: '1257L NONCUM', label: '1257L X' }
	])('should read the emergency code $text with Scotland chosen', ({ text, label }) => {
		expect(readTaxCode(text, [THREE_RATE_YEAR], true)).toEqual({
			success: true,
			data: { kind: 'suffix', codeNumber: 1257, isCumulative: false, isWelsh: false, label }
		});
	});

	// The emergency code follows the year's allowance: £13,000 makes it 1300L, and 1257L M1 is
	// then a code like any other, which needs its S
	it('should read the emergency code of the year given with Scotland chosen', () => {
		expect(readTaxCode('1300L M1', [HIGHER_ALLOWANCE_YEAR], true)).toEqual({
			success: true,
			data: {
				kind: 'suffix',
				codeNumber: 1300,
				isCumulative: false,
				isWelsh: false,
				label: '1300L M1'
			}
		});
		expect(readTaxCode('1257L M1', [HIGHER_ALLOWANCE_YEAR], true)).toEqual({
			success: false,
			error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE
		});
	});

	it('should turn away an emergency code that only the second year has', () => {
		expect(readTaxCode('1257L M1', [THREE_RATE_YEAR, THREE_RATE_YEAR], true).success).toBe(true);
		expect(readTaxCode('1300L M1', [HIGHER_ALLOWANCE_YEAR, THREE_RATE_YEAR], true)).toEqual({
			success: false,
			error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE
		});
	});

	// Outside Scotland a code ending in W1, M1 or X reads whatever its number
	it('should read 1257L M1 outside Scotland in a year with another emergency code', () => {
		expect(readTaxCode('1257L M1', [HIGHER_ALLOWANCE_YEAR], false).success).toBe(true);
	});

	// A blank field gives no code, so the payroll builds one from the pay
	it.for<{ text: string }>([{ text: '' }, { text: ' 	 ' }])(
		'should read "$text" as no code',
		({ text }) => {
			expect(readTaxCode(text, [THREE_RATE_YEAR], false)).toEqual({
				success: true,
				data: undefined
			});
		}
	);

	// The first message that fits. Each code here but the D codes fails the pattern as it stands;
	// the D codes read, but three rates hold no D2, and the message names the digit typed, the C
	// left off
	it.for<{ text: string; error: string }>([
		{ text: 'OT', error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: 'COT', error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: 'DO', error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: 'CDO', error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: 'OT M1', error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: '1257', error: taxCodeLetterMissingMessage(false) },
		{ text: '1257 M1', error: taxCodeLetterMissingMessage(false) },
		{ text: 'C1257', error: taxCodeLetterMissingMessage(false) },
		{ text: 'CNT', error: taxCodeFormatMessage(false) },
		{ text: '0L', error: taxCodeFormatMessage(false) },
		{ text: '01257L', error: taxCodeFormatMessage(false) },
		{ text: 'K0', error: taxCodeFormatMessage(false) },
		{ text: 'K10000', error: taxCodeFormatMessage(false) },
		{ text: '1000000L', error: taxCodeFormatMessage(false) },
		{ text: '1257P', error: taxCodeFormatMessage(false) },
		{ text: '1257Y', error: taxCodeFormatMessage(false) },
		{ text: '1257L W2', error: taxCodeFormatMessage(false) },
		{ text: '1257L/M1', error: taxCodeFormatMessage(false) },
		{ text: 'CC1257L', error: taxCodeFormatMessage(false) },
		{ text: 'K100L', error: taxCodeFormatMessage(false) },
		{ text: 'D2', error: noSuchDCodeMessage(2, false) },
		{ text: 'CD2', error: noSuchDCodeMessage(2, false) },
		{ text: 'D9', error: noSuchDCodeMessage(9, false) }
	])('should turn away $text with its message', ({ text, error }) => {
		expect(readTaxCode(text, [THREE_RATE_YEAR], false)).toEqual({ success: false, error });
	});

	// A code that reads must agree with where the person pays income tax: an S code needs
	// Scotland chosen, and with Scotland chosen every code but NT and the emergency code needs
	// its S, a Welsh code included. Only the standard code with W1, M1 or X after it is the
	// emergency code: not the standard code alone, another code with M1, another number or
	// letter, or the Welsh form. That message comes before the one for a D code, whose bands the
	// nation picks: six Scottish rates hold no SD4. A code that does not read gets the message
	// for its writing whatever is chosen, with examples that the nation chosen takes, and there
	// is no SNT (paragraph 7.1 of HMRC's Specification for PAYE Tax Table Routines v24.0), no
	// SK0, and no code with both S and C
	it.for<{ text: string; isScottish: boolean; error: string }>([
		{ text: 'S1257L', isScottish: false, error: TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE },
		{ text: 'SBR', isScottish: false, error: TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE },
		{ text: 'SK100 M1', isScottish: false, error: TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE },
		{ text: 'SD4', isScottish: false, error: TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE },
		{ text: '1257L', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'C1257L', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'K475', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'BR', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'D2', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'K475 M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'BR M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: '0T M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: '1256L M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: '1257T M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'C1257L M1', isScottish: true, error: TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE },
		{ text: 'SD4', isScottish: true, error: noSuchDCodeMessage(4, true) },
		{ text: 'SD9 X', isScottish: true, error: noSuchDCodeMessage(9, true) },
		{ text: 'SOT', isScottish: true, error: TAX_CODE_LETTER_O_MESSAGE },
		{ text: 'S1257', isScottish: true, error: taxCodeLetterMissingMessage(true) },
		{ text: 'S1257', isScottish: false, error: taxCodeLetterMissingMessage(false) },
		{ text: 'SNT', isScottish: true, error: taxCodeFormatMessage(true) },
		{ text: 'SNT', isScottish: false, error: taxCodeFormatMessage(false) },
		{ text: 'SK0', isScottish: true, error: taxCodeFormatMessage(true) },
		{ text: 'SC1257L', isScottish: true, error: taxCodeFormatMessage(true) },
		{ text: 'CS1257L', isScottish: true, error: taxCodeFormatMessage(true) }
	])(
		'should turn away $text with its message when Scotland chosen is $isScottish',
		({ text, isScottish, error }) => {
			expect(readTaxCode(text, [THREE_RATE_YEAR], isScottish)).toEqual({ success: false, error });
		}
	);

	// D1 needs three rates, so it reads where each year has them, and the second year alone can
	// lack them
	it('should accept a D code that each year holds', () => {
		expect(readTaxCode('D1', [THREE_RATE_YEAR, THREE_RATE_YEAR], false)).toEqual({
			success: true,
			data: CODE_D1
		});
	});

	it('should turn away a D code that only the second year lacks', () => {
		expect(readTaxCode('D1', [THREE_RATE_YEAR, TWO_RATE_YEAR], false)).toEqual({
			success: false,
			error: noSuchDCodeMessage(1, false)
		});
	});

	// A run of digits reads as a code number with its letter missing
	it.for([
		{
			label: 'a run of 100,000 digits',
			text: LONG_DIGITS_TEXT,
			error: taxCodeLetterMissingMessage(false)
		},
		{
			label: 'a run of 100,000 letters',
			text: LONG_LETTERS_TEXT,
			error: taxCodeFormatMessage(false)
		}
	])(
		'should turn away $label quickly with its message',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text, error }) => {
			expect(readTaxCode(text, [THREE_RATE_YEAR], false)).toEqual({ success: false, error });
		}
	);
});

describe('isOnScottishBands', () => {
	// A payroll works a code on the Scottish bands only when the code has the S (paragraphs
	// 4.3.4, 5.4 and 6.4 of HMRC's Specification for PAYE Tax Table Routines v24.0, read 11
	// December 2026)
	it.for([
		CODE_SBR,
		CODE_SD3,
		{ ...CODE_1257L, label: 'S1257L' },
		{ ...CODE_K475, label: 'SK475' }
	])('should put $label on the Scottish bands', (taxCode) => {
		expect(isOnScottishBands(taxCode)).toBe(true);
	});

	it.for([
		CODE_1257L,
		{ ...CODE_1257L, isCumulative: false, label: '1257L M1' },
		{ ...CODE_1257L, isWelsh: true, label: 'C1257L' },
		CODE_K475,
		CODE_BR,
		CODE_D0,
		CODE_NT
	])('should put $label on the rest-of-UK bands', (taxCode) => {
		expect(isOnScottishBands(taxCode)).toBe(false);
	});
});

describe('checkTaxCodeForYear', () => {
	// D0 needs a rate one place above the basic rate and D1 two, so three rates hold BR, D0 and D1,
	// two rates hold BR and D0, and one rate BR alone. The short tables fail a check that holds a
	// fixed list of codes. Codes other than BR and D pass
	it.for<{ taxCode: TaxCode; bands: readonly TaxBand[]; bandCount: number }>([
		{ taxCode: CODE_BR, bands: THREE_BANDS, bandCount: 3 },
		{ taxCode: CODE_D0, bands: THREE_BANDS, bandCount: 3 },
		{ taxCode: CODE_D1, bands: THREE_BANDS, bandCount: 3 },
		{ taxCode: CODE_CD1_M1, bands: THREE_BANDS, bandCount: 3 },
		{ taxCode: CODE_D0, bands: TWO_BANDS, bandCount: 2 },
		{ taxCode: CODE_BR, bands: ONE_BAND, bandCount: 1 },
		{ taxCode: CODE_K475, bands: ONE_BAND, bandCount: 1 },
		{ taxCode: CODE_1257L, bands: ONE_BAND, bandCount: 1 },
		{ taxCode: CODE_NT, bands: ONE_BAND, bandCount: 1 }
	])('should accept $taxCode.label with $bandCount rates', ({ taxCode, bands }) => {
		expect(
			checkTaxCodeForYear(taxCode, { restOfUkBands: bands, scottishBands: SCOTTISH_BANDS }, false)
		).toEqual({ success: true, data: taxCode });
	});

	// The message names the digit typed, the C left off
	it.for<{ taxCode: TaxCode; bands: readonly TaxBand[]; bandCount: number; error: string }>([
		{ taxCode: CODE_D2, bands: THREE_BANDS, bandCount: 3, error: noSuchDCodeMessage(2, false) },
		{ taxCode: CODE_CD2, bands: THREE_BANDS, bandCount: 3, error: noSuchDCodeMessage(2, false) },
		{ taxCode: CODE_D9, bands: THREE_BANDS, bandCount: 3, error: noSuchDCodeMessage(9, false) },
		{ taxCode: CODE_D1, bands: TWO_BANDS, bandCount: 2, error: noSuchDCodeMessage(1, false) },
		{ taxCode: CODE_D0, bands: ONE_BAND, bandCount: 1, error: noSuchDCodeMessage(0, false) }
	])('should turn away $taxCode.label with $bandCount rates', ({ taxCode, bands, error }) => {
		expect(
			checkTaxCodeForYear(taxCode, { restOfUkBands: bands, scottishBands: SCOTTISH_BANDS }, false)
		).toEqual({ success: false, error });
	});

	// A Scottish code is checked against the Scottish bands: SD0 needs a rate one place above the
	// Scottish basic rate, the second band, and SD3 four, so six rates hold SBR and SD0 to SD3 and
	// not SD4, and five rates lose SD3. The message names the code with its S
	it.for<{ taxCode: TaxCode; scottishBands: readonly TaxBand[]; bandCount: number }>([
		{ taxCode: CODE_SBR, scottishBands: SCOTTISH_BANDS, bandCount: 6 },
		{ taxCode: CODE_SD0, scottishBands: SCOTTISH_BANDS, bandCount: 6 },
		{ taxCode: CODE_SD3, scottishBands: SCOTTISH_BANDS, bandCount: 6 },
		{ taxCode: CODE_1257L, scottishBands: FIVE_SCOTTISH_BANDS, bandCount: 5 }
	])(
		'should accept $taxCode.label with $bandCount Scottish rates',
		({ taxCode, scottishBands }) => {
			expect(
				checkTaxCodeForYear(taxCode, { restOfUkBands: ONE_BAND, scottishBands }, true)
			).toEqual({
				success: true,
				data: taxCode
			});
		}
	);

	it.for<{
		taxCode: TaxCode;
		scottishBands: readonly TaxBand[];
		bandCount: number;
		error: string;
	}>([
		{
			taxCode: CODE_SD4,
			scottishBands: SCOTTISH_BANDS,
			bandCount: 6,
			error: noSuchDCodeMessage(4, true)
		},
		{
			taxCode: CODE_SD3,
			scottishBands: FIVE_SCOTTISH_BANDS,
			bandCount: 5,
			error: noSuchDCodeMessage(3, true)
		}
	])(
		'should turn away $taxCode.label with $bandCount Scottish rates',
		({ taxCode, scottishBands, error }) => {
			expect(
				checkTaxCodeForYear(taxCode, { restOfUkBands: THREE_BANDS, scottishBands }, true)
			).toEqual({ success: false, error });
		}
	);
});

describe('personalAllowanceAfterTaperPence', () => {
	// Income Tax Act 2007 section 35 on legislation.gov.uk, read 1 December 2026: half the
	// excess over £100,000 comes off, and a part pound is rounded up. £100,001.99 takes off
	// £0.995, which rounds back up to £12,570, while £100,002 takes off £1. £110,000 takes
	// off £5,000. £125,139.99 leaves half a penny, which rounds up to £1. £150,000 would
	// take off £25,000, more than the whole allowance, which never falls below £0 (GOV.UK's
	// Income Tax rates page, read 1 December 2026)
	it.for<{ incomePence: number; allowancePence: number }>([
		{ incomePence: 0, allowancePence: 1_257_000 },
		{ incomePence: 10_000_000, allowancePence: 1_257_000 },
		{ incomePence: 10_000_100, allowancePence: 1_257_000 },
		{ incomePence: 10_000_199, allowancePence: 1_257_000 },
		{ incomePence: 10_000_200, allowancePence: 1_256_900 },
		{ incomePence: 10_000_300, allowancePence: 1_256_900 },
		{ incomePence: 11_000_000, allowancePence: 757_000 },
		{ incomePence: 12_513_999, allowancePence: 100 },
		{ incomePence: 12_514_000, allowancePence: 0 },
		{ incomePence: 12_514_001, allowancePence: 0 },
		{ incomePence: 15_000_000, allowancePence: 0 }
	])(
		'should leave $allowancePence pence of allowance on $incomePence pence of income',
		({ incomePence, allowancePence }) => {
			expect(personalAllowanceAfterTaperPence(incomePence, ALLOWANCE_AND_LIMIT)).toBe(
				allowancePence
			);
		}
	);

	// Made-up figures, unlike the years offered, so that a hard-coded £12,570 or £100,000
	// fails: an allowance of £10,000 that tapers above £50,000. £50,000 leaves it whole,
	// and £60,000 is £10,000 over the limit, which takes £5,000 off
	it.for<{ incomePence: number; allowancePence: number }>([
		{ incomePence: 5_000_000, allowancePence: 1_000_000 },
		{ incomePence: 6_000_000, allowancePence: 500_000 }
	])(
		'should leave $allowancePence pence on $incomePence pence with the figures it is given',
		({ incomePence, allowancePence }) => {
			expect(
				personalAllowanceAfterTaperPence(incomePence, {
					personalAllowancePence: 1_000_000,
					taperThresholdPence: 5_000_000
				})
			).toBe(allowancePence);
		}
	);
});

describe('allowanceGoneAtPence', () => {
	// £100,000 + 2 × £12,570 = £125,140, the first income that leaves no allowance
	it('should give the income at which the taper has taken the whole allowance', () => {
		const goneAtPence = allowanceGoneAtPence(ALLOWANCE_AND_LIMIT);
		expect(goneAtPence).toBe(12_514_000);
		expect(personalAllowanceAfterTaperPence(goneAtPence, ALLOWANCE_AND_LIMIT)).toBe(0);
		expect(personalAllowanceAfterTaperPence(goneAtPence - 1, ALLOWANCE_AND_LIMIT)).toBe(100);
	});
});

describe('taxCodeFromAllowance', () => {
	// HMRC's PAYE Manual, updated 29 October 2026, read 1 and 2 December 2026: PAYE11065
	// drops the last digit and gives code 1 for £1 to £19, and PAYE11045 gives T once the
	// taper has cut the allowance. £12,570, the allowance in 2024 to 2025, 2025 to 2026
	// and 2026 to 2027, gives 1257L, HMRC's emergency code in each year (P9X for 2026,
	// updated 19 February 2026, and HMRC's Rates and thresholds for employers for each
	// year, read 1 and 2 December 2026). A built code runs cumulatively and is not Welsh
	it.for<{ allowancePence: number; codeNumber: number; label: string }>([
		{ allowancePence: 1_257_000, codeNumber: 1257, label: '1257L' },
		{ allowancePence: 1_256_900, codeNumber: 1256, label: '1256T' },
		{ allowancePence: 2000, codeNumber: 2, label: '2T' },
		{ allowancePence: 1900, codeNumber: 1, label: '1T' },
		{ allowancePence: 100, codeNumber: 1, label: '1T' },
		{ allowancePence: 0, codeNumber: 0, label: '0T' }
	])(
		'should give $label for $allowancePence pence of allowance',
		({ allowancePence, codeNumber, label }) => {
			expect(taxCodeFromAllowance(allowancePence, ALLOWANCE_AND_LIMIT, false)).toEqual({
				kind: 'suffix',
				codeNumber,
				isCumulative: true,
				isWelsh: false,
				label
			});
		}
	);

	// A Scottish taxpayer's code is the same code with S in front, S0T included (paragraph
	// 4.3.1(b) of HMRC's Specification for PAYE Tax Table Routines v24.0; GOV.UK's "Tax codes:
	// what your tax code means", read 11 December 2026). The allowance and its taper are the
	// same in Scotland, so £110,000 of income leaves £7,570 and gives S757T
	it.for<{ allowancePence: number; codeNumber: number; label: string }>([
		{ allowancePence: 1_257_000, codeNumber: 1257, label: 'S1257L' },
		{ allowancePence: 757_000, codeNumber: 757, label: 'S757T' },
		{ allowancePence: 0, codeNumber: 0, label: 'S0T' }
	])(
		'should give $label for $allowancePence pence of allowance in Scotland',
		({ allowancePence, codeNumber, label }) => {
			expect(taxCodeFromAllowance(allowancePence, ALLOWANCE_AND_LIMIT, true)).toEqual({
				kind: 'suffix',
				codeNumber,
				isCumulative: true,
				isWelsh: false,
				label
			});
		}
	);
});

describe('twoJobsTaxCodes', () => {
	// The 2026 to 2027 allowance and bands, written out as above
	const YEAR = {
		personalAllowancePence: 1_257_000,
		restOfUkBands: THREE_BANDS,
		scottishBands: SCOTTISH_BANDS
	};

	// Worked by hand, each job's monthly pay × 12 as its year. With the main job's year at least
	// the allowance, the main job takes the code for the allowance and the other job BR while
	// the main job's taxable income is below £37,700.00, D0 from there and D1 from £125,140.00.
	// Below the allowance, the main job's share is its year cut to whole pounds, the other job
	// takes the rest up to its own year cut to whole pounds, and anything left returns to the
	// main job (PAYE11055 of HMRC's PAYE Manual; the rounding is the app's own)
	it.for<{
		row: string;
		mainIncomePence: number;
		secondaryIncomePence: number;
		allowancePence: number;
		main: string;
		secondary: string;
	}>([
		// £8,000.04 and £6,999.96: £8,000 to job 1, the £4,570 left to job 2
		{
			row: '£8,000 and £7,000',
			mainIncomePence: 800_004,
			secondaryIncomePence: 699_996,
			allowancePence: 1_257_000,
			main: '800T',
			secondary: '457L'
		},
		// Combined £110,000.04 tapers the allowance to £7,570; main taxable £52,430.00
		{
			row: '£60,000 and £50,000',
			mainIncomePence: 6_000_000,
			secondaryIncomePence: 5_000_004,
			allowancePence: 757_000,
			main: '757T',
			secondary: 'D0'
		},
		// £8,000 to job 1, £3,000 of the £4,570 left to job 2, and £1,570 back to job 1
		{
			row: '£8,000 and £3,000',
			mainIncomePence: 800_004,
			secondaryIncomePence: 300_000,
			allowancePence: 1_257_000,
			main: '957T',
			secondary: '300L'
		},
		// Worked by hand: job 2's £250.05 a month gives £3,000.60, cut to £3,000, so £1,570 goes
		// back to job 1 as in the row above. Without the cut job 1 keeps £9,569.40, and rounding
		// to £3,001 leaves it £9,569: 956T either way
		{
			row: '£8,000 and job 2 at £250.05 a month',
			mainIncomePence: 800_004,
			secondaryIncomePence: 300_060,
			allowancePence: 1_257_000,
			main: '957T',
			secondary: '300L'
		},
		// £12,570.00 reaches the allowance, so job 2 takes BR, with main taxable £0.00
		{
			row: 'the main job at the allowance',
			mainIncomePence: 1_257_000,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: '1257L',
			secondary: 'BR'
		},
		// £12,569.88 is below it, so £12,569 goes to job 1 and the £1 left to job 2
		{
			row: 'the main job below the allowance',
			mainIncomePence: 1_256_988,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: '1256T',
			secondary: '1L'
		},
		// Worked by hand, at each limit and a penny below: main taxable £37,700.00 and
		// £37,699.99, then £125,140.00 and £125,139.99 with no allowance
		{
			row: 'the D0 limit',
			mainIncomePence: 5_027_000,
			secondaryIncomePence: 999_996,
			allowancePence: 1_257_000,
			main: '1257L',
			secondary: 'D0'
		},
		{
			row: 'a penny below the D0 limit',
			mainIncomePence: 5_026_999,
			secondaryIncomePence: 999_996,
			allowancePence: 1_257_000,
			main: '1257L',
			secondary: 'BR'
		},
		{
			row: 'the D1 limit',
			mainIncomePence: 12_514_000,
			secondaryIncomePence: 999_996,
			allowancePence: 0,
			main: '0T',
			secondary: 'D1'
		},
		{
			row: 'a penny below the D1 limit',
			mainIncomePence: 12_513_999,
			secondaryIncomePence: 999_996,
			allowancePence: 0,
			main: '0T',
			secondary: 'D0'
		}
	])(
		'should give $main and $secondary for $row',
		({ mainIncomePence, secondaryIncomePence, allowancePence, main, secondary }) => {
			const codes = twoJobsTaxCodes(
				{ mainIncomePence, secondaryIncomePence, allowancePence },
				YEAR,
				false
			);
			expect([codes.main.label, codes.secondary.label]).toEqual([main, secondary]);
		}
	);

	// Worked by hand on the Scottish bands. Both codes start with S. The other job takes SBR
	// while the main job's taxable income is below £16,956.00, the top of the basic band, the
	// starter band below £3,967.00 included, since no flat-rate code charges 19%; then SD0 from
	// there, SD1 from £31,092.00, SD2 from £62,430.00 and SD3 from £125,140.00 with no
	// allowance. Each limit is tried and a penny below it: with the allowance, main years of
	// £29,526.00, £43,662.00 and £75,000.00
	it.for<{
		row: string;
		mainIncomePence: number;
		secondaryIncomePence: number;
		allowancePence: number;
		main: string;
		secondary: string;
	}>([
		// £8,000 to job 1, the £4,570 left to job 2, as outside Scotland
		{
			row: 'a main job below the allowance',
			mainIncomePence: 800_004,
			secondaryIncomePence: 699_996,
			allowancePence: 1_257_000,
			main: 'S800T',
			secondary: 'S457L'
		},
		// Main taxable £0.00, so the other job's first penny is in the starter band
		{
			row: 'the main job at the allowance',
			mainIncomePence: 1_257_000,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SBR'
		},
		// Main taxable £3,967.00, where the starter band ends
		{
			row: 'the top of the starter band',
			mainIncomePence: 1_653_700,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SBR'
		},
		{
			row: 'a penny below the SD0 limit',
			mainIncomePence: 2_952_599,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SBR'
		},
		{
			row: 'the SD0 limit',
			mainIncomePence: 2_952_600,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SD0'
		},
		{
			row: 'a penny below the SD1 limit',
			mainIncomePence: 4_366_199,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SD0'
		},
		{
			row: 'the SD1 limit',
			mainIncomePence: 4_366_200,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SD1'
		},
		{
			row: 'a penny below the SD2 limit',
			mainIncomePence: 7_499_999,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SD1'
		},
		{
			row: 'the SD2 limit',
			mainIncomePence: 7_500_000,
			secondaryIncomePence: 600_000,
			allowancePence: 1_257_000,
			main: 'S1257L',
			secondary: 'SD2'
		},
		{
			row: 'a penny below the SD3 limit',
			mainIncomePence: 12_513_999,
			secondaryIncomePence: 999_996,
			allowancePence: 0,
			main: 'S0T',
			secondary: 'SD2'
		},
		{
			row: 'the SD3 limit',
			mainIncomePence: 12_514_000,
			secondaryIncomePence: 999_996,
			allowancePence: 0,
			main: 'S0T',
			secondary: 'SD3'
		}
	])(
		'should give $main and $secondary in Scotland for $row',
		({ mainIncomePence, secondaryIncomePence, allowancePence, main, secondary }) => {
			const codes = twoJobsTaxCodes(
				{ mainIncomePence, secondaryIncomePence, allowancePence },
				YEAR,
				true
			);
			expect([codes.main.label, codes.secondary.label]).toEqual([main, secondary]);
		}
	);

	// The Scottish flat-rate code holds its place among the six Scottish bands, so SD0 is the
	// third band: a main job of £30,000.00 has taxable income of £17,430.00, past £16,956.00
	it('should build whole Scottish codes', () => {
		expect(
			twoJobsTaxCodes(
				{ mainIncomePence: 3_000_000, secondaryIncomePence: 600_000, allowancePence: 1_257_000 },
				YEAR,
				true
			)
		).toEqual({ main: { ...CODE_1257L, label: 'S1257L' }, secondary: CODE_SD0 });
	});

	// No flat-rate code charges the starter rate, so while the other job's first penny is in the
	// starter band its SBR still holds the basic band's place and takes 20%, not 19%: with main
	// taxable income of £0.00, and of £3,966.99, a penny below the top of the starter band
	it.for([1_257_000, 1_653_699])(
		'should give SBR the basic band for a first penny in the starter band: main year %d',
		(mainIncomePence) => {
			expect(
				twoJobsTaxCodes(
					{ mainIncomePence, secondaryIncomePence: 600_000, allowancePence: 1_257_000 },
					YEAR,
					true
				).secondary
			).toEqual(CODE_SBR);
		}
	);

	// Built codes run cumulatively and are not Welsh. With a main job of £60,000.00 its taxable
	// income is £60,000.00 less £12,570 = £47,430.00, past £37,700.00, so D0
	it('should build whole codes', () => {
		expect(
			twoJobsTaxCodes(
				{ mainIncomePence: 1_256_988, secondaryIncomePence: 600_000, allowancePence: 1_257_000 },
				YEAR,
				false
			)
		).toEqual({
			main: {
				kind: 'suffix',
				codeNumber: 1256,
				isCumulative: true,
				isWelsh: false,
				label: '1256T'
			},
			secondary: { kind: 'suffix', codeNumber: 1, isCumulative: true, isWelsh: false, label: '1L' }
		});
		expect(
			twoJobsTaxCodes(
				{ mainIncomePence: 6_000_000, secondaryIncomePence: 2_000_004, allowancePence: 1_257_000 },
				YEAR,
				false
			)
		).toEqual({ main: CODE_1257L, secondary: CODE_D0 });
	});

	// Made-up figures, written out so that the limits are read from the bands given: a £10,000
	// allowance and a first band to £20,000, so D0 starts at a main year of £30,000.00
	it.for<{ mainIncomePence: number; secondary: string }>([
		{ mainIncomePence: 3_000_000, secondary: 'D0' },
		{ mainIncomePence: 2_999_999, secondary: 'BR' }
	])(
		'should read the limits from the bands given: $secondary',
		({ mainIncomePence, secondary }) => {
			const codes = twoJobsTaxCodes(
				{ mainIncomePence, secondaryIncomePence: 500_000, allowancePence: 1_000_000 },
				{
					personalAllowancePence: 1_000_000,
					restOfUkBands: [{ upToPence: 2_000_000, rateBp: 2000 }, { rateBp: 4000 }],
					scottishBands: SCOTTISH_BANDS
				},
				false
			);
			expect([codes.main.label, codes.secondary.label]).toEqual(['1000L', secondary]);
		}
	);
});

describe('flatRateCodes', () => {
	const YEAR = { restOfUkBands: THREE_BANDS, scottishBands: SCOTTISH_BANDS };

	it('should list BR, D0 and D1 with the three rates outside Scotland', () => {
		expect(flatRateCodes(YEAR, false)).toEqual([
			{ label: 'BR', rateBp: 2000 },
			{ label: 'D0', rateBp: 4000 },
			{ label: 'D1', rateBp: 4500 }
		]);
	});

	// No code charges the starter rate, so the list starts at the basic rate
	it('should list SBR and SD0 to SD3 for Scotland, and no code for the starter rate', () => {
		expect(flatRateCodes(YEAR, true)).toEqual([
			{ label: 'SBR', rateBp: 2000 },
			{ label: 'SD0', rateBp: 2100 },
			{ label: 'SD1', rateBp: 4200 },
			{ label: 'SD2', rateBp: 4500 },
			{ label: 'SD3', rateBp: 4800 }
		]);
	});
});

describe('freePayToDatePence', () => {
	// Rows marked HMRC are Examples 1 and 3 of Tables B to D (April 2026). The others are
	// worked by paragraphs 1.5, 4.3.1 and 4.3.2 of HMRC's Specification for PAYE Tax Table
	// Routines v24.0, read 2 December 2026.
	// 1257 is 2 blocks and 257: (257 × £10 + £9) ÷ 52 = £49.5961, rounded up to £49.60,
	// plus 2 × £96.16 gives £241.92 a week; ÷ 12 gives £214.92 + 2 × £416.67 = £1,048.26
	// a month. 1000 keeps a remainder of 500: £5,009 ÷ 12 = £417.4166, rounded up to
	// £417.42, plus £416.67 gives £834.09. 800 is £3,009 ÷ 12 = £250.75 exactly, plus
	// £416.67. Code 1 is £19 ÷ 12 = £1.5833, rounded up to £1.59. The first two-weekly
	// payday reads table week 2 and the first four-weekly payday week 4 (CWG2 2026 to 2027,
	// paragraph 1.7), so they come to 2 × £241.92 = £483.84 and 4 × £241.92 = £967.68.
	// 1567 is 3 blocks and 67, so £679 ÷ 52 = £13.0576, up to £13.06, + 3 × £96.16 =
	// £301.54, and £679 ÷ 12 = £56.5833, up to £56.59, + 3 × £416.67 = £1,306.60; 1500 is 2
	// blocks and 500, so £5,009 ÷ 52 = £96.3269, up to £96.33, + £192.32 = £288.65, and
	// £417.42 + £833.34 = £1,250.76. K154's additional pay is the same sum for 154,
	// £1,549 ÷ 52 = £29.7884, up to £29.79, and £1,549 ÷ 12 = £129.0833, up to £129.09
	it.for<{
		codeNumber: number;
		payFrequency: PayFrequency;
		tableNumber: number;
		freePayPence: number;
	}>([
		{ codeNumber: 1257, payFrequency: 'weekly', tableNumber: 1, freePayPence: 24_192 },
		{ codeNumber: 1257, payFrequency: 'two-weekly', tableNumber: 2, freePayPence: 48_384 },
		{ codeNumber: 1257, payFrequency: 'four-weekly', tableNumber: 4, freePayPence: 96_768 },
		{ codeNumber: 1257, payFrequency: 'monthly', tableNumber: 1, freePayPence: 104_826 },
		{ codeNumber: 1257, payFrequency: 'monthly', tableNumber: 12, freePayPence: 1_257_912 },
		{ codeNumber: 1257, payFrequency: 'weekly', tableNumber: 52, freePayPence: 1_257_984 },
		{ codeNumber: 1000, payFrequency: 'monthly', tableNumber: 1, freePayPence: 83_409 },
		{ codeNumber: 800, payFrequency: 'monthly', tableNumber: 1, freePayPence: 66_742 },
		// HMRC, Example 1
		{ codeNumber: 431, payFrequency: 'monthly', tableNumber: 4, freePayPence: 143_968 },
		// HMRC, Example 3
		{ codeNumber: 431, payFrequency: 'weekly', tableNumber: 11, freePayPence: 91_366 },
		{ codeNumber: 1567, payFrequency: 'weekly', tableNumber: 1, freePayPence: 30_154 },
		{ codeNumber: 1567, payFrequency: 'monthly', tableNumber: 1, freePayPence: 130_660 },
		{ codeNumber: 1500, payFrequency: 'weekly', tableNumber: 1, freePayPence: 28_865 },
		{ codeNumber: 1500, payFrequency: 'monthly', tableNumber: 1, freePayPence: 125_076 },
		{ codeNumber: 154, payFrequency: 'weekly', tableNumber: 1, freePayPence: 2979 },
		{ codeNumber: 154, payFrequency: 'monthly', tableNumber: 1, freePayPence: 12_909 },
		{ codeNumber: 1, payFrequency: 'monthly', tableNumber: 1, freePayPence: 159 },
		{ codeNumber: 0, payFrequency: 'monthly', tableNumber: 12, freePayPence: 0 }
	])(
		'should give $freePayPence pence for code $codeNumber at table $tableNumber of $payFrequency pay',
		({ codeNumber, payFrequency, tableNumber, freePayPence }) => {
			expect(freePayToDatePence({ codeNumber, payFrequency, tableNumber })).toBe(freePayPence);
		}
	);
});
