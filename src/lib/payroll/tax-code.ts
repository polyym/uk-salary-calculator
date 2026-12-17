import type { Result } from '#lib/result.ts';
import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import {
	MONTHLY_FREE_PAY_BLOCK_PENCE,
	NUMBER_ONLY_PATTERN,
	PENCE_PER_POUND,
	SCOTTISH_BASIC_RATE_BAND_INDEX,
	TAX_CODE_BLOCK_SIZE,
	TAX_CODE_RANGE_TOP_PENCE,
	TAX_CODE_UNIT_PENCE,
	TAX_TABLE_MONTHS,
	TAX_TABLE_WEEKS,
	WEEKLY_FREE_PAY_BLOCK_PENCE
} from '#lib/constants.ts';
import {
	noSuchDCodeMessage,
	TAX_CODE_LETTER_O_MESSAGE,
	TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE,
	TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE,
	taxCodeFormatMessage,
	taxCodeLetterMissingMessage
} from '#lib/errors.ts';
import { incomeTaxBands } from '#lib/tax-years.ts';

interface TaxCodeFields {
	/** False for a code ending in W1, M1 or X, which works out each payday alone */
	readonly isCumulative: boolean;
	/** True for a code starting with C, which uses Welsh rates */
	readonly isWelsh: boolean;
	/** The code as GOV.UK writes it, such as 1257L, K475 M1, C1257L X or S1257L */
	readonly label: string;
}

/** Describes a code with a number: free pay for L, M, N, T and 0T, or additional pay for K. */
interface NumberedTaxCode extends TaxCodeFields {
	readonly kind: 'suffix' | 'k';
	/** 0 for 0T, otherwise 1 to 999999 for a suffix code and 1 to 9999 for K */
	readonly codeNumber: number;
}

/** Describes BR or a D code: every penny of pay at one band's rate. */
interface FlatRateTaxCode extends TaxCodeFields {
	readonly kind: 'flat-rate';
	/**
	 * The band whose rate applies, among the bands of the code's nation: 0 for BR, 1 for D0 and
	 * 2 for D1, a D digit plus one; and 1 for SBR and 2 to 5 for SD0 to SD3, a D digit plus two,
	 * since the Scottish starter rate sits below the basic rate
	 */
	readonly bandIndex: number;
}

/** Describes NT: no tax. */
interface NoTaxCode extends TaxCodeFields {
	readonly kind: 'no-tax';
}

export type TaxCode = NumberedTaxCode | FlatRateTaxCode | NoTaxCode;

interface TwoJobsCodeInput {
	/**
	 * The main job's year of pay for income tax, its extra payday included: the job with more
	 * of it, and job 1 on a tie
	 */
	readonly mainIncomePence: number;
	/** The secondary job's year of pay for income tax, its extra payday included */
	readonly secondaryIncomePence: number;
	/**
	 * The one personal allowance for both jobs, after the taper on their adjusted net income
	 * added up: always a whole number of pounds
	 */
	readonly allowancePence: number;
}

interface FreePayInput {
	/** The tax code's number, 0 or more, such as 1257 for 1257L */
	readonly codeNumber: number;
	readonly payFrequency: PayFrequency;
	/**
	 * The tax table's week, 1 to 52, or month, 1 to 12. Two-weekly pay uses weeks 2, 4, 6
	 * and so on, and four-weekly pay weeks 4, 8, 12 and so on.
	 */
	readonly tableNumber: number;
}

/** Holds the named groups of TAX_CODE_PATTERN that a tax code is built from. */
interface TaxCodeParts {
	/** C for Wales or S for Scotland */
	readonly nation?: string;
	readonly number?: string;
	readonly zeroT?: string;
	readonly kNumber?: string;
	readonly basicRate?: string;
	readonly dDigit?: string;
	readonly noTax?: string;
	readonly basis?: string;
}

// A tax code with no spaces, in capitals: an optional C or S, then a number of 1 to 6 digits
// with L, M, N or T after it, 0T, K with 1 to 4 digits, BR or D with one digit; or NT on
// its own; then an optional W1, M1 or X. The digit counts hold the largest numbers, 999999
// and K9999 (paragraph 3.3.2 of HMRC's Specification for PAYE Tax Table Routines v24.0,
// and PAYE11015 of HMRC's PAYE Manual)
const TAX_CODE_PATTERN =
	/^(?:(?<nation>[CS])?(?:(?<number>[1-9]\d{0,5})(?<suffix>[LMNT])|(?<zeroT>0T)|K(?<kNumber>[1-9]\d{0,3})|(?<basicRate>BR)|D(?<dDigit>\d))|(?<noTax>NT))(?<basis>W1|M1|X)?$/;

// Some payslips print NONCUM where a code works out each payday alone (GOV.UK's "Tax codes:
// emergency tax codes")
const NONCUM_PATTERN = /NONCUM$/;

/**
 * Reads a tax code that someone typed, in capitals or not and with any spaces, and checks it
 * against where they pay income tax and against the bands of each tax year it is for, as
 * `checkTaxCodeForYear` does. A trailing NONCUM is read as X. A code starting with S uses the
 * Scottish rates, so it needs Scotland chosen, and with Scotland chosen a code must start with
 * S, with two exceptions: NT covers the whole UK and has no S form, and there is one emergency
 * code for the whole UK, which never takes an S, so a Scottish taxpayer's payslips can show it
 * as it is. Sources: paragraphs 3.3.2, 7.1 and 12.1 of HMRC's Specification for PAYE Tax Table
 * Routines v24.0; PAYE11015 and PAYE11075 of HMRC's PAYE Manual; GOV.UK's "Tax codes:
 * emergency tax codes" and "Understanding your employees' tax codes: what the letters mean",
 * which also give the way the label is written.
 * @param taxYears - The year chosen, or both years compared
 * @param isScottish - True when Scotland is chosen as where the person pays income tax
 * @returns The code; undefined for a blank field, which means the code is built from the
 *   pay; or the first message that fits: a start that disagrees with the nation chosen, a D
 *   code a year lacks, the letter O for zero, a missing letter, or the general one. The last
 *   two give examples that the nation chosen takes. The message for a D code names no year:
 *   each year offered has the same number of bands for a nation, so a D code fails in all of
 *   them or in none. It never corrects a code.
 */
export function readTaxCode(
	text: string,
	taxYears: readonly Pick<TaxYear, 'personalAllowancePence' | 'restOfUkBands' | 'scottishBands'>[],
	isScottish: boolean
): Result<TaxCode | undefined> {
	const normalised = text.replaceAll(/\s/g, '').toUpperCase().replace(NONCUM_PATTERN, 'X');
	if (normalised === '') {
		return { success: true, data: undefined };
	}
	const parts: TaxCodeParts | undefined = TAX_CODE_PATTERN.exec(normalised)?.groups;
	if (parts !== undefined) {
		if (
			parts.noTax === undefined &&
			(parts.nation === 'S') !== isScottish &&
			!isEmergencyCode(normalised, parts.basis, taxYears)
		) {
			return {
				success: false,
				error: isScottish
					? TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE
					: TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE
			};
		}
		const taxCode = taxCodeFromParts(parts, normalised);
		for (const taxYear of taxYears) {
			const checked = checkTaxCodeForYear(taxCode, taxYear, isScottish);
			if (!checked.success) {
				return checked;
			}
		}
		return { success: true, data: taxCode };
	}
	if (TAX_CODE_PATTERN.test(normalised.replaceAll('O', '0'))) {
		return { success: false, error: TAX_CODE_LETTER_O_MESSAGE };
	}
	if (NUMBER_ONLY_PATTERN.test(normalised)) {
		return { success: false, error: taxCodeLetterMissingMessage(isScottish) };
	}
	return { success: false, error: taxCodeFormatMessage(isScottish) };
}

/**
 * Checks a tax code against a tax year's bands for the nation chosen. D0 taxes all pay at the
 * first rate above the basic rate, D1 at the second and so on, so a D code needs that many
 * bands above the basic rate; every other code passes (paragraphs 6.4 and 10.1 and Appendices A
 * and B of HMRC's Specification for PAYE Tax Table Routines v24.0). Worked from the year given,
 * so each year checks itself.
 * @param isScottish - True for the Scottish bands; a BR or D code must have been read or built
 *   for the same nation
 * @returns The code unchanged, or the message for a D code the bands do not hold
 */
export function checkTaxCodeForYear(
	taxCode: TaxCode,
	taxYear: Pick<TaxYear, 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): Result<TaxCode> {
	if (
		taxCode.kind === 'flat-rate' &&
		taxCode.bandIndex >= incomeTaxBands(taxYear, isScottish).length
	) {
		// Every year has the basic rate's band, which BR charges, so a failing code is a D code
		return {
			success: false,
			error: noSuchDCodeMessage(dDigitForBand(taxCode.bandIndex, isScottish), isScottish)
		};
	}
	return { success: true, data: taxCode };
}

/**
 * Tells whether a payroll works a code on the Scottish bands. The S at the code's start decides
 * it, and not where the person lives: a suffix or K code with no S or C goes through the
 * rest-of-UK income test, and BR and a D code with neither take the rest-of-UK rates (paragraphs
 * 4.3.4, 5.4 and 6.4 of HMRC's Specification for PAYE Tax Table Routines v24.0). So the
 * emergency code, which never has an S (paragraph 12.1), puts a Scottish taxpayer's payslips on
 * the rest-of-UK bands, while the tax they owe for the year stays on the Scottish ones.
 */
export function isOnScottishBands(taxCode: TaxCode): boolean {
	// Of the starts the code pattern allows, only the S for Scotland is an S
	return taxCode.label.startsWith('S');
}

/**
 * Works out the personal allowance for a whole tax year after the taper. Above the
 * income limit it falls by half of the excess, and a part pound is rounded up (Income
 * Tax Act 2007, section 35). It never falls below £0.
 * @param adjustedNetIncomePence - The year's adjusted net income, 0 or more
 * @returns Always a whole number of pounds: the full allowance for £0 and up to the income
 *   limit, and 0 from £125,140 in the years offered
 */
export function personalAllowanceAfterTaperPence(
	adjustedNetIncomePence: number,
	taxYear: Pick<TaxYear, 'personalAllowancePence' | 'taperThresholdPence'>
): number {
	const excessPence = adjustedNetIncomePence - taxYear.taperThresholdPence;
	if (excessPence <= 0) {
		return taxYear.personalAllowancePence;
	}
	// Half an odd excess ends in half a penny, so the sum runs in half pence, which stay whole
	const allowanceHalfPence = 2 * taxYear.personalAllowancePence - excessPence;
	return Math.max(0, Math.ceil(allowanceHalfPence / (2 * PENCE_PER_POUND)) * PENCE_PER_POUND);
}

/**
 * Gives the adjusted net income at which the taper leaves no personal allowance. The allowance
 * falls by half of the income over the limit (Income Tax Act 2007, section 35), so it is gone at
 * the limit plus twice the allowance: £125,140 in the years offered.
 */
export function allowanceGoneAtPence(
	taxYear: Pick<TaxYear, 'personalAllowancePence' | 'taperThresholdPence'>
): number {
	return taxYear.taperThresholdPence + 2 * taxYear.personalAllowancePence;
}

/**
 * Builds the tax code that a correctly coded payroll holds for a yearly allowance: the
 * allowance in pounds with its last digit dropped, and 1 for £1 to £19, with L for the
 * year's full allowance and T when the taper has cut it (HMRC's PAYE Manual, PAYE11065
 * and PAYE11045). The code runs cumulatively and is not Welsh.
 * @param allowancePence - The yearly allowance after the taper, always a whole number of
 *   pounds
 * @param isScottish - True to start the code with S, as a Scottish taxpayer's code does
 * @returns The code, and 0T or S0T for an allowance of £0
 */
export function taxCodeFromAllowance(
	allowancePence: number,
	taxYear: Pick<TaxYear, 'personalAllowancePence'>,
	isScottish: boolean
): TaxCode {
	return codeForAllowance(
		allowancePence,
		allowancePence < taxYear.personalAllowancePence ? 'T' : 'L',
		isScottish
	);
}

/**
 * Builds the codes for two jobs, or a job and a pension, that share one personal allowance,
 * as HMRC usually shares it: the job that pays more uses it first, and allowance it cannot use
 * moves to the secondary job, PAYE11055's secondary source (GOV.UK's "How tax works if you have
 * more than one job"). When the main job's year of pay reaches the allowance, the main job takes
 * the code for the whole allowance, and the secondary job the flat-rate code of the band its
 * first penny falls in above the main job's taxable income, its year of pay less the allowance:
 * BR below the top of the first band, D0 from there and D1 from the top of the second, read from
 * the year's bands. HMRC may set such a code when all or a substantial part of the pay is taxed
 * at that rate (Income Tax (Pay As You Earn) Regulations 2003, regulation 15); the band of the
 * first penny reads it as all. A Scottish taxpayer's secondary job takes SBR below the top of
 * the Scottish basic band, and SD0 to SD3 band by band above it. No flat-rate code charges the
 * Scottish starter rate, the band below the one SBR charges (paragraphs 5.4 and 6.4 and G1 in
 * Appendix B of HMRC's Specification for PAYE Tax Table Routines v24.0), so a first penny in the
 * starter band takes SBR too, which takes the basic rate on pay that owes the starter rate: the
 * app's own choice, and the tax owed for the year shows the difference. When the main job's year
 * is below the allowance, its share is that year cut to whole pounds, the secondary job's share
 * is the rest up to its own year cut to whole pounds, and anything still left goes back to the
 * main job (HMRC's PAYE Manual, PAYE11055 and PAYE13115). The secondary job's code then ends in
 * L and the main job's in T, the second of the two ways PAYE11055 gives: no source says which
 * HMRC uses, so this is the app's own choice, and the letter changes no figure. Both codes run
 * cumulatively and are not Welsh.
 * @param isScottish - True to read the Scottish bands and start both codes with S
 */
export function twoJobsTaxCodes(
	{ mainIncomePence, secondaryIncomePence, allowancePence }: TwoJobsCodeInput,
	taxYear: Pick<TaxYear, 'personalAllowancePence' | 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): { readonly main: TaxCode; readonly secondary: TaxCode } {
	if (mainIncomePence >= allowancePence) {
		const mainTaxablePence = mainIncomePence - allowancePence;
		const basicBandIndex = basicRateBandIndex(isScottish);
		// A band's top is in the band, so the first penny above the main job's taxable income
		// falls in the first band whose top is higher; the last band has no top
		const bandIndex = Math.max(
			basicBandIndex,
			incomeTaxBands(taxYear, isScottish).findIndex(
				({ upToPence }) => upToPence === undefined || upToPence > mainTaxablePence
			)
		);
		return {
			main: taxCodeFromAllowance(allowancePence, taxYear, isScottish),
			secondary: {
				kind: 'flat-rate',
				bandIndex,
				isCumulative: true,
				isWelsh: false,
				label: flatRateLabel(bandIndex, isScottish)
			}
		};
	}
	const secondarySharePence = Math.min(
		allowancePence - allowanceSharePence(mainIncomePence),
		allowanceSharePence(secondaryIncomePence)
	);
	// The main job keeps all the secondary job cannot use, its own share and anything left over
	return {
		main: codeForAllowance(allowancePence - secondarySharePence, 'T', isScottish),
		secondary: codeForAllowance(secondarySharePence, 'L', isScottish)
	};
}

/**
 * Lists a nation's flat-rate codes for a year, lowest rate first, each with the rate it charges
 * on all pay: BR, then a D code for each band above the basic rate, each starting with S for a
 * Scottish taxpayer.
 */
export function flatRateCodes(
	taxYear: Pick<TaxYear, 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): readonly { readonly label: string; readonly rateBp: number }[] {
	return incomeTaxBands(taxYear, isScottish)
		.map(({ rateBp }, bandIndex) => ({ label: flatRateLabel(bandIndex, isScottish), rateBp }))
		.slice(basicRateBandIndex(isScottish));
}

/**
 * Gives the place of the basic rate among the bands `incomeTaxBands` picks for a nation,
 * counting the lowest band as 0: the band BR or SBR charges, and the lowest whose limit a
 * relief at source claim raises.
 */
export function basicRateBandIndex(isScottish: boolean): number {
	return isScottish ? SCOTTISH_BASIC_RATE_BAND_INDEX : 0;
}

/**
 * Works out free pay to date at a tax table week or month, as paragraphs 1.5, 4.3.1 and
 * 4.3.2 of HMRC's Specification for PAYE Tax Table Routines v24.0 set out. Code 1257
 * gives £12,579.84 over 52 weeks and £12,579.12 over 12 months, not £12,579, because
 * the blocks of 500 and the rest each round up on their own. A K code's additional pay
 * to date is the same figure for its number (paragraph 4.3.2).
 * @returns Whole pence, and 0 for code 0 (0T)
 */
export function freePayToDatePence({
	codeNumber,
	payFrequency,
	tableNumber
}: FreePayInput): number {
	if (codeNumber === 0) {
		return 0;
	}
	// A remainder of 1 to 500, so that a multiple of 500 keeps a remainder of 500
	const blocks = Math.floor((codeNumber - 1) / TAX_CODE_BLOCK_SIZE);
	const remainderUnits = codeNumber - blocks * TAX_CODE_BLOCK_SIZE;
	const isMonthly = payFrequency === 'monthly';
	const tablePeriods = isMonthly ? TAX_TABLE_MONTHS : TAX_TABLE_WEEKS;
	const blockPence = isMonthly ? MONTHLY_FREE_PAY_BLOCK_PENCE : WEEKLY_FREE_PAY_BLOCK_PENCE;
	// HMRC cuts the quotient to a hundredth of a penny before rounding up. Whole pence
	// ÷ 52 or ÷ 12 leave at least 1/52 of a penny when they leave anything, so rounding
	// the exact quotient up gives the same answer
	const remainderPence = Math.ceil(
		(remainderUnits * TAX_CODE_UNIT_PENCE + TAX_CODE_RANGE_TOP_PENCE) / tablePeriods
	);
	return tableNumber * (remainderPence + blocks * blockPence);
}

/**
 * Builds the cumulative code that is not Welsh for a yearly allowance: the allowance in pounds
 * with its last digit dropped, and 1 for £1 to £19 (HMRC's PAYE Manual, PAYE11065). An
 * allowance of £0 is 0T whatever the suffix. A Scottish taxpayer's code starts with S.
 * @param allowancePence - Always a whole number of pounds
 */
function codeForAllowance(allowancePence: number, suffix: 'L' | 'T', isScottish: boolean): TaxCode {
	// PAYE11065 gives code 1 for £1 to £9, which dropping the last digit would make 0
	const codeNumber =
		allowancePence === 0 ? 0 : Math.max(1, Math.floor(allowancePence / TAX_CODE_UNIT_PENCE));
	const label = codeNumber === 0 ? '0T' : String(codeNumber) + suffix;
	return {
		kind: 'suffix',
		codeNumber,
		isCumulative: true,
		isWelsh: false,
		label: isScottish ? `S${label}` : label
	};
}

/**
 * Works out the most of a split allowance that one job's year of pay can use: the year cut to
 * the whole pound below. The rounding is the app's own, since no source says how HMRC turns a
 * split allowance into code numbers.
 * @param yearPayPence - The job's year of pay for income tax, 0 or more
 */
function allowanceSharePence(yearPayPence: number): number {
	return Math.floor(yearPayPence / PENCE_PER_POUND) * PENCE_PER_POUND;
}

/**
 * Tells whether a typed code is the emergency code of every year given: the code for the year's
 * full personal allowance, with no S or C, followed by W1, M1 or X (paragraph 12.1 of HMRC's
 * Specification for PAYE Tax Table Routines v24.0; "Emergency tax codes" in GOV.UK's "Rates and
 * thresholds for employers" for each year). The same code without W1, M1 or X is not one.
 * @param normalised - The code with no spaces, in capitals
 * @param basis - The W1, M1 or X that the code ends in, when it has one
 */
function isEmergencyCode(
	normalised: string,
	basis: string | undefined,
	taxYears: readonly Pick<TaxYear, 'personalAllowancePence'>[]
): boolean {
	return (
		basis !== undefined &&
		taxYears.every(
			(taxYear) =>
				normalised ===
				taxCodeFromAllowance(taxYear.personalAllowancePence, taxYear, false).label + basis
		)
	);
}

/**
 * Turns the parts the code pattern found into a tax code, with its label as GOV.UK writes
 * it: the code, then a space and W1, M1 or X when there is one.
 */
function taxCodeFromParts(parts: TaxCodeParts, normalised: string): TaxCode {
	const basicBandIndex = basicRateBandIndex(parts.nation === 'S');
	const base = {
		isCumulative: parts.basis === undefined,
		isWelsh: parts.nation === 'C',
		label:
			parts.basis === undefined
				? normalised
				: `${normalised.slice(0, -parts.basis.length)} ${parts.basis}`
	};
	if (parts.number !== undefined) {
		return { ...base, kind: 'suffix', codeNumber: Number(parts.number) };
	}
	if (parts.zeroT !== undefined) {
		return { ...base, kind: 'suffix', codeNumber: 0 };
	}
	if (parts.kNumber !== undefined) {
		return { ...base, kind: 'k', codeNumber: Number(parts.kNumber) };
	}
	if (parts.basicRate !== undefined) {
		return { ...base, kind: 'flat-rate', bandIndex: basicBandIndex };
	}
	if (parts.dDigit !== undefined) {
		return { ...base, kind: 'flat-rate', bandIndex: basicBandIndex + 1 + Number(parts.dDigit) };
	}
	return { ...base, kind: 'no-tax' };
}

/** Names the flat-rate code that charges a band's rate, from the basic rate band up. */
function flatRateLabel(bandIndex: number, isScottish: boolean): string {
	const digit = dDigitForBand(bandIndex, isScottish);
	return `${isScottish ? 'S' : ''}${digit < 0 ? 'BR' : `D${String(digit)}`}`;
}

/** Gives a D code's digit from the band whose rate it charges: D0 is the band above BR's. */
function dDigitForBand(bandIndex: number, isScottish: boolean): number {
	return bandIndex - basicRateBandIndex(isScottish) - 1;
}
