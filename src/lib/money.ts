import type { Result } from './result.ts';
import type { AmountPeriod, PayFrequency } from './tax-years.ts';
import {
	DECIMAL_TEXT_PATTERN,
	FULL_RATE_BP,
	HUNDREDTHS_PER_WHOLE,
	MAX_GROSS_PENCE,
	PAYDAYS_PER_YEAR,
	PENCE_PER_POUND,
	PERIODS_PER_YEAR,
	POUNDS_TEXT_PATTERN
} from './constants.ts';
import {
	AMOUNT_FORMAT_MESSAGE,
	AMOUNT_MISSING_MESSAGE,
	AMOUNT_ZERO_MESSAGE,
	amountTooLargeMessage
} from './errors.ts';

/** Holds an amount stated for a period, such as £100 a month. */
export interface PeriodAmount {
	/** Whole pence, more than 0 */
	readonly amountPence: number;
	readonly amountPeriod: AmountPeriod;
}

const GBP_FORMAT = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });

// Older engines throw unless the minimum falls with the maximum, as pounds sterling start at
// two decimal places
const GBP_WHOLE_POUNDS_FORMAT = new Intl.NumberFormat('en-GB', {
	style: 'currency',
	currency: 'GBP',
	minimumFractionDigits: 0,
	maximumFractionDigits: 0
});

// A plus sign as well as a minus, so that a rise never reads as an amount alone
const GBP_CHANGE_FORMAT = new Intl.NumberFormat('en-GB', {
	style: 'currency',
	currency: 'GBP',
	signDisplay: 'exceptZero'
});

// Up to two decimal places, so that a rate such as 1.85% is shown in full
const PERCENT_FORMAT = new Intl.NumberFormat('en-GB', {
	style: 'percent',
	maximumFractionDigits: 2
});

// One decimal place always, the step a share is rounded to, so that the shares in a list read
// alike
const SHARE_FORMAT = new Intl.NumberFormat('en-GB', {
	style: 'percent',
	minimumFractionDigits: 1,
	maximumFractionDigits: 1
});

// No commas, so that the text reads back through `parseHundredths` when a field starts with it
const HUNDREDTHS_FORMAT = new Intl.NumberFormat('en-GB', {
	maximumFractionDigits: 2,
	useGrouping: false
});

/**
 * Formats whole pence for display, such as £1,234.50. Callers round to whole
 * pence first: given a fraction of a penny, the formatter would round it by a
 * rule of its own.
 */
export function formatPence(pence: number): string {
	return GBP_FORMAT.format(pence / PENCE_PER_POUND);
}

/**
 * Formats a whole number of pounds, held in pence, with no pence shown, such as £30,042 for
 * 3,004,200. Callers pass whole pounds: given a part of a pound, the formatter would round it by
 * a rule of its own.
 */
export function formatWholePounds(pence: number): string {
	return GBP_WHOLE_POUNDS_FORMAT.format(pence / PENCE_PER_POUND);
}

/**
 * Formats a change in whole pence with its sign, such as +£180.00 for a rise and -£900.00 for a
 * fall, and £0.00, with no sign, for no change. As with `formatPence`, callers round to whole
 * pence first.
 */
export function formatChangePence(pence: number): string {
	return GBP_CHANGE_FORMAT.format(pence / PENCE_PER_POUND);
}

/** Formats a rate in basis points for display, such as 20% for 2,000. */
export function formatRateBp(rateBp: number): string {
	return PERCENT_FORMAT.format(rateBp / FULL_RATE_BP);
}

/**
 * Formats a share of gross pay in basis points with one decimal place always, such as 80.0% for
 * 8,000 and 2.7% for 270. Callers pass a whole number of `SHARE_STEP_BP`.
 */
export function formatShareBp(shareBp: number): string {
	return SHARE_FORMAT.format(shareBp / FULL_RATE_BP);
}

/**
 * Formats whole hundredths as the number they stand for, with no trailing zeros, as a field
 * shows it: 37.5 for 3,750 and 2 for 200.
 */
export function formatHundredths(hundredths: number): string {
	return HUNDREDTHS_FORMAT.format(hundredths / HUNDREDTHS_PER_WHOLE);
}

/**
 * Reads an amount of pounds that someone typed, as `POUNDS_TEXT_PATTERN`
 * describes it, up to `MAX_GROSS_PENCE`. It never throws.
 * @returns Whole pence, or the message to show beside the field. Blank text
 *   gets a message, never 0.
 */
export function parsePounds(text: string): Result<number> {
	const trimmed = text.trim();
	// Before the pattern, so that blank text gets its own message, not the format one
	if (trimmed === '') {
		return { success: false, error: AMOUNT_MISSING_MESSAGE };
	}
	if (!POUNDS_TEXT_PATTERN.test(trimmed)) {
		return { success: false, error: AMOUNT_FORMAT_MESSAGE };
	}
	// Rounded, because 0.29 × 100 is 28.999999999999996 in floating point
	const pence = Math.round(Number(trimmed.replace('£', '').replaceAll(',', '')) * PENCE_PER_POUND);
	if (pence > MAX_GROSS_PENCE) {
		return { success: false, error: amountTooLargeMessage(formatPence(MAX_GROSS_PENCE)) };
	}
	return { success: true, data: pence };
}

/**
 * Reads an amount of pounds that must be more than £0, such as a fixed pension amount: as
 * `parsePounds` reads it, then a message for £0. It never throws.
 * @returns Whole pence, from 1 up to `MAX_GROSS_PENCE`, or the message to show beside the
 *   field. Blank text gets the message for a missing amount.
 */
export function parsePositivePounds(text: string): Result<number> {
	const result = parsePounds(text);
	if (result.success && result.data === 0) {
		return { success: false, error: AMOUNT_ZERO_MESSAGE };
	}
	return result;
}

/**
 * Reads a plain number typed with up to two decimal places, as `DECIMAL_TEXT_PATTERN`
 * describes it, into whole hundredths: 37.5 gives 3,750, and 5.25 gives 525, which is also
 * 5.25% in basis points. It never throws.
 * @returns Whole hundredths, 0 or more, with no upper limit; or undefined for any text the
 *   pattern refuses, blank text included, so that each caller shows its own message
 */
export function parseHundredths(text: string): number | undefined {
	const trimmed = text.trim();
	if (!DECIMAL_TEXT_PATTERN.test(trimmed)) {
		return undefined;
	}
	// Rounded, because 0.29 × 100 is 28.999999999999996 in floating point
	return Math.round(Number(trimmed) * HUNDREDTHS_PER_WHOLE);
}

/**
 * Turns an amount stated for one period into the amount for each payday: the amount × the
 * times its period comes in a year (1, 12, 13, 26 or 52), ÷ the paydays in a year at the pay
 * frequency (12, 13, 26 or 52), to the nearest penny, with an exact half penny going up,
 * rounded once. An amount stated for the pay frequency comes back as entered, since
 * multiplying and dividing by the same count gives whole pence back. No HMRC rule covers
 * this, so the rule is the app's own; `splitYearlyPayPence` and `averagePerPeriodPence` are
 * the app's other roundings of a share of pay.
 * @returns Whole pence for every payday, the extra one included
 */
export function amountPerPaydayPence(amount: PeriodAmount, payFrequency: PayFrequency): number {
	return Math.round(
		(amount.amountPence * PERIODS_PER_YEAR[amount.amountPeriod]) / PAYDAYS_PER_YEAR[payFrequency]
	);
}

/**
 * Splits yearly pay into equal pay for each payday, to the nearest penny, with
 * an exact half penny going up. No HMRC rule covers this division, so the rule
 * is the app's own. `averagePerPeriodPence` has the same body and stays apart,
 * so that either rule can change alone.
 * @param yearlyPence - Whole pence, 0 or more
 * @param paydays - The paydays in a year, 1 or more, such as 12 for monthly pay
 * @returns Whole pence, and 0 for no pay
 */
export function splitYearlyPayPence(yearlyPence: number, paydays: number): number {
	return Math.round(yearlyPence / paydays);
}

/**
 * Shows a total as an average over shorter periods, such as a yearly figure a
 * month at a time, to the nearest penny, with an exact half penny going up. No
 * HMRC rule covers this division, so the rule is the app's own.
 * `splitYearlyPayPence` has the same body and stays apart, so that either rule
 * can change alone.
 * @param totalPence - Whole pence, 0 or more
 * @param periods - The periods the total covers, 1 or more, such as 52 weeks or 260
 *   working days
 * @returns Whole pence, and 0 for a total of 0
 */
export function averagePerPeriodPence(totalPence: number, periods: number): number {
	return Math.round(totalPence / periods);
}
