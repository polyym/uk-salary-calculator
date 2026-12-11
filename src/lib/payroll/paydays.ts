import type { PayFrequency } from '#lib/tax-years.ts';
import {
	DAYS_IN_52_WEEKS,
	ISO_DATE_LENGTH,
	MS_PER_DAY,
	PAY_CYCLE_DAYS,
	PAYDAYS_PER_YEAR,
	TAX_YEAR_START_DAY,
	TAX_YEAR_START_MONTH
} from '#lib/constants.ts';

/** Describes the extra payday that weekly, two-weekly or four-weekly pay has in some tax years. */
export interface ExtraPayday {
	/** The payday's date as YYYY-MM-DD */
	readonly date: string;
	/**
	 * Its week number on HMRC's Full Payment Submission: 53 for weekly, 54 for
	 * two-weekly and 56 for four-weekly pay. Its tax uses the week 1, 2 or 4 table,
	 * never this number.
	 */
	readonly weekNumber: 53 | 54 | 56;
}

/** Holds a tax year's paydays at one pay frequency. */
export interface PayCalendar {
	/** The tax table week or month of each ordinary payday, in order */
	readonly tableNumbers: readonly number[];
	/** The payday after the 52nd week, when the year has one; it comes last */
	readonly extraPayday?: ExtraPayday;
}

// CWG2 2026 to 2027, paragraph 1.13
const EXTRA_PAYDAY_WEEK_NUMBERS: Readonly<
	Record<Exclude<PayFrequency, 'monthly'>, ExtraPayday['weekNumber']>
> = {
	weekly: 53,
	'two-weekly': 54,
	'four-weekly': 56
};

const PAYDAY_DATE_FORMAT = new Intl.DateTimeFormat('en-GB', {
	weekday: 'long',
	day: 'numeric',
	month: 'long',
	year: 'numeric',
	// The dates are midnight in UTC, which is the day before west of UTC
	timeZone: 'UTC'
});

const TAX_PERIOD_LIST_FORMAT = new Intl.ListFormat('en-GB');

/**
 * Lists a tax year's paydays at one pay frequency: the table week or month of
 * each ordinary payday, and the extra payday when the year has one.
 * @param startYear - The calendar year in which the tax year's 6 April falls
 * @param paydayDate - Any payday of the cycle, from any year, as YYYY-MM-DD with a
 *   four-digit year, on its regular date rather than a day it was moved to for a
 *   weekend or bank holiday. Without it there is no extra payday, and monthly pay
 *   never has one and ignores it. A blank field is passed as no date, never as an
 *   empty string.
 */
export function findPaydays(
	payFrequency: PayFrequency,
	startYear: number,
	paydayDate?: string
): PayCalendar {
	const paydays = PAYDAYS_PER_YEAR[payFrequency];
	// Counted from the year's first payday, so two-weekly pay uses weeks 2, 4 and so
	// on, and four-weekly pay 4, 8 and so on, whichever tax week a date falls in
	const step = tableNumberStep(payFrequency);
	const tableNumbers: number[] = [];
	for (let count = 1; count <= paydays; count += 1) {
		tableNumbers.push(count * step);
	}
	if (payFrequency === 'monthly' || paydayDate === undefined) {
		return { tableNumbers };
	}
	const cycleDays = PAY_CYCLE_DAYS[payFrequency];
	const yearStartDay = taxYearStartDay(startYear);
	// Date.parse reads YYYY-MM-DD as midnight in UTC. % keeps the sign of the left
	// side, so the cycle is added back for a payday before 6 April.
	const daysFromYearStart = Date.parse(paydayDate) / MS_PER_DAY - yearStartDay;
	const firstPaydayOffset = ((daysFromYearStart % cycleDays) + cycleDays) % cycleDays;
	const extraPaydayDay = yearStartDay + firstPaydayOffset + DAYS_IN_52_WEEKS;
	if (extraPaydayDay >= taxYearStartDay(startYear + 1)) {
		return { tableNumbers };
	}
	return {
		tableNumbers,
		extraPayday: {
			// The ISO form starts with YYYY-MM-DD
			date: new Date(extraPaydayDay * MS_PER_DAY).toISOString().slice(0, ISO_DATE_LENGTH),
			weekNumber: EXTRA_PAYDAY_WEEK_NUMBERS[payFrequency]
		}
	};
}

/**
 * Finds the payday that a visitor's pick from a list of a year's paydays points at: the
 * ordinary payday of the number picked, or the extra payday, while the year has it, and
 * otherwise the last ordinary payday, where the list starts. The extra payday is taxed alone,
 * so a pick never moves between it and an ordinary payday when the list changes. This is the
 * app's own choice, so that a result never points at a payday the year lacks.
 * @param pick - An ordinary payday's number, from 1, or 'extra' for the extra payday; none
 *   before the visitor picks
 * @returns The payday's number, as `Payslip.paydayNumber` counts it: the extra payday's is one
 *   more than the last ordinary payday's
 */
export function pickedPaydayNumber(calendar: PayCalendar, pick?: number | 'extra'): number {
	const ordinaryPaydays = calendar.tableNumbers.length;
	if (pick === 'extra' && calendar.extraPayday !== undefined) {
		return ordinaryPaydays + 1;
	}
	if (typeof pick === 'number' && pick <= ordinaryPaydays) {
		return pick;
	}
	return ordinaryPaydays;
}

/**
 * Formats a payday's date for the page, such as Monday, 5 April 2027.
 * @param date - The date as YYYY-MM-DD
 */
export function formatPaydayDate(date: string): string {
	return PAYDAY_DATE_FORMAT.format(Date.parse(date));
}

/**
 * Names payslips by their tax weeks or months, as CWG2 2026 to 2027 paragraph 1.7 numbers
 * them: two-weekly payday 6 is week 12. Paydays in a row are named as one range, such as
 * month 2 to month 12, so that a list of every payday stays short. The extra payday keeps
 * its own week number, 53, 54 or 56 (paragraph 1.13), and follows week 52 in a row.
 * @param taxPeriods - Tax weeks or months in order, as `Payslip.taxPeriod` holds them
 * @returns The names as a list, such as "week 1, week 3 to week 5 and week 9", and an empty
 *   string for none
 */
export function formatTaxPeriods(
	payFrequency: PayFrequency,
	taxPeriods: readonly number[]
): string {
	const step = tableNumberStep(payFrequency);
	const runs: { first: number; last: number }[] = [];
	for (const taxPeriod of taxPeriods) {
		const run = runs.at(-1);
		if (run !== undefined && taxPeriod === run.last + step) {
			run.last = taxPeriod;
		} else {
			runs.push({ first: taxPeriod, last: taxPeriod });
		}
	}
	return TAX_PERIOD_LIST_FORMAT.format(
		runs.map(({ first, last }) =>
			first === last
				? formatTaxPeriod(payFrequency, first)
				: `${formatTaxPeriod(payFrequency, first)} to ${formatTaxPeriod(payFrequency, last)}`
		)
	);
}

/**
 * Names a payslip by its tax week or month, as CWG2 2026 to 2027 paragraph 1.7 numbers them:
 * month 4 on monthly pay, and week 12 for two-weekly payday 6. The extra payday keeps its own
 * week number, 53, 54 or 56 (paragraph 1.13).
 * @param taxPeriod - The tax week or month, as `Payslip.taxPeriod` holds it
 * @returns Lower case, such as "month 4" or "week 53", for use inside a sentence or brackets
 */
export function formatTaxPeriod(payFrequency: PayFrequency, taxPeriod: number): string {
	const periodName = payFrequency === 'monthly' ? 'month' : 'week';
	return `${periodName} ${String(taxPeriod)}`;
}

/**
 * Gives the tax weeks from one payday to the next, 1, 2 or 4, or 1 month on monthly pay
 * (CWG2 2026 to 2027 paragraph 1.7).
 */
function tableNumberStep(payFrequency: PayFrequency): number {
	return payFrequency === 'monthly' ? 1 : PAYDAYS_PER_YEAR.weekly / PAYDAYS_PER_YEAR[payFrequency];
}

/**
 * Gives 6 April of a year as a count of whole days in UTC from 1 January 1970,
 * so that a clock change cannot move a payday.
 */
function taxYearStartDay(startYear: number): number {
	// Date.UTC counts months from 0
	return Date.UTC(startYear, TAX_YEAR_START_MONTH - 1, TAX_YEAR_START_DAY) / MS_PER_DAY;
}
