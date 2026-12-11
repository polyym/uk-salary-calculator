import type { PeriodAmount } from '#lib/money.ts';
import type { Result } from '#lib/result.ts';
import type { AmountPeriod, PayFrequency } from '#lib/tax-years.ts';
import {
	HUNDREDTHS_PER_WHOLE,
	MAX_HOURS_PER_WEEK_HUNDREDTHS,
	MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS,
	MAX_OVERTIME_MULTIPLE_HUNDREDTHS,
	MONTHS_PER_YEAR,
	PAYDAYS_PER_YEAR,
	WEEKS_PER_YEAR
} from '#lib/constants.ts';
import {
	HOURS_PER_WEEK_MESSAGE,
	OVERTIME_HOURS_MESSAGE,
	OVERTIME_MULTIPLE_MESSAGE
} from '#lib/errors.ts';
import { amountPerPaydayPence, parseHundredths, parsePounds } from '#lib/money.ts';

/** Holds pay and the hours it buys, so that the hourly rate is their quotient, never rounded alone. */
interface HourlyRate {
	readonly payPence: number;
	/** More than 0 */
	readonly hoursHundredths: number;
}

/** Holds one overtime rate: hours a month at a multiple of hourly pay. */
interface OvertimeLine {
	/** 0 to 74,400, such as 750 for 7.5 hours */
	readonly hoursPerMonthHundredths: number;
	/** More than 0 and up to 1,000, such as 150 for 1.5 times */
	readonly multipleHundredths: number;
}

interface OvertimeHours {
	readonly kind: 'hours';
	readonly lines: readonly OvertimeLine[];
	readonly hourlyRate: HourlyRate;
	/**
	 * True when the scheme counts overtime as pensionable pay, which a percentage of gross pay
	 * is worked on; qualifying earnings count it whatever this says
	 */
	readonly isPensionable: boolean;
}

/** Describes overtime as a set amount for a year, a month or a week. */
interface OvertimeLumpSum extends PeriodAmount {
	readonly kind: 'lump-sum';
	/** As `OvertimeHours.isPensionable` */
	readonly isPensionable: boolean;
}

/** Describes overtime as the payroll takes it, the same on every payday. */
export type Overtime = OvertimeHours | OvertimeLumpSum;

/**
 * Describes overtime on an hourly rate as the overtime fields give it, with no hourly rate yet:
 * overtime by hours is paid on the typed rate.
 */
export type OvertimeChoice = Omit<OvertimeHours, 'hourlyRate'> | OvertimeLumpSum;

/** Describes overtime by hours on a salary, before the salary is turned into an hourly rate. */
interface SalaryOvertimeHours extends Omit<OvertimeHours, 'hourlyRate'> {
	/** The usual hours a week: more than 0 and up to 16,800, such as 3,750 for 37.5 hours */
	readonly hoursPerWeekHundredths: number;
}

/** Describes overtime on a salary as the overtime fields give it. */
export type SalaryOvertimeChoice = SalaryOvertimeHours | OvertimeLumpSum;

/** Names how the overtime fields say overtime is paid, or that there is none. */
export type OvertimeMethod = OvertimeChoice['kind'] | 'none';

/** Holds one overtime rate's fields as typed. */
interface OvertimeRateTexts {
	readonly hoursText: string;
	readonly multipleText: string;
}

/** Holds the overtime fields on pay by the hour as the visitor left them. */
export interface OvertimeEntries {
	readonly method: OvertimeMethod;
	/** In page order */
	readonly rates: readonly OvertimeRateTexts[];
	readonly amountText: string;
	readonly amountPeriod: AmountPeriod;
	/** True when the pensionable box is ticked, which counts only on a percentage of gross pay */
	readonly isPensionableTicked: boolean;
	/** True when the pension is a percentage of gross pay */
	readonly isOnGrossPay: boolean;
}

/** Holds the overtime fields on a salary, with the usual hours a week as typed. */
export interface SalaryOvertimeEntries extends OvertimeEntries {
	readonly hoursPerWeekText: string;
}

/**
 * Names an overtime field: a rate's hours or multiple, the rate counted from 0 in page order, or
 * the hours a week or the set amount.
 */
export type OvertimeField =
	| { readonly name: 'hours' | 'multiple'; readonly rate: number }
	| { readonly name: 'hours-per-week' }
	| { readonly name: 'amount' };

/** Gives what the overtime fields hold, or the first message in page order and its field. */
export type OvertimeReading<T> =
	{ success: true; data: T } | { success: false; error: string; field: OvertimeField };

/**
 * Gives the overtime the payroll takes on a salary: overtime by hours gets the salary's hourly
 * rate for its hours a week, and a set amount or no overtime comes back as it is.
 */
export function overtimeOnSalary(
	choice: SalaryOvertimeChoice | undefined,
	yearlySalaryPence: number
): Overtime | undefined {
	if (choice?.kind !== 'hours') {
		return choice;
	}
	const { hoursPerWeekHundredths, ...hours } = choice;
	return { ...hours, hourlyRate: hourlyRateFromSalary(yearlySalaryPence, hoursPerWeekHundredths) };
}

/**
 * Gives a typed hourly rate as the pay for one hour, so that overtime is paid on the rate
 * itself. The typed rate is the contract's own, so it is not turned into a year and back. No
 * source sets the rate overtime is paid on, so this is the app's own choice.
 * @param hourlyRatePence - More than 0
 */
export function hourlyRateFromTypedRate(hourlyRatePence: number): HourlyRate {
	return { payPence: hourlyRatePence, hoursHundredths: HUNDREDTHS_PER_WHOLE };
}

/**
 * Works out the overtime on each payday. Overtime by hours is the hours a month × the
 * multiple, added up over the rates, × 12 months × the hourly rate, ÷ the paydays in a year
 * (12, 13, 26 or 52), worked exactly and rounded once to the nearest penny, an exact half
 * penny going up. A set amount goes through `amountPerPaydayPence`. GOV.UK's "Overtime: your
 * rights", under "Overtime pay", leaves the rate to the contract, and no source sets how to
 * share overtime out over paydays or round it, so the method is the app's own. Every payday
 * pays the same, the extra payday, week 53, 54 or 56, included.
 * @returns Whole pence, and 0 when no rate has any hours
 */
export function overtimePerPaydayPence(overtime: Overtime, payFrequency: PayFrequency): number {
	if (overtime.kind === 'lump-sum') {
		return amountPerPaydayPence(overtime, payFrequency);
	}
	// Hours and multiples are both in hundredths, so this counts a year's hours of pay at the
	// hourly rate in ten-thousandths: 23 hours' pay a month is 2,760,000
	let paidHoursPerYearTenThousandths = 0;
	for (const { hoursPerMonthHundredths, multipleHundredths } of overtime.lines) {
		paidHoursPerYearTenThousandths +=
			hoursPerMonthHundredths * multipleHundredths * MONTHS_PER_YEAR;
	}
	const { payPence, hoursHundredths } = overtime.hourlyRate;
	// Ten-thousandths of an hour over the rate's hundredths of an hour leave 100 to divide by
	return multiplyDivideRoundedPence(
		paidHoursPerYearTenThousandths,
		payPence,
		hoursHundredths,
		HUNDREDTHS_PER_WHOLE * PAYDAYS_PER_YEAR[payFrequency]
	);
}

/**
 * Reads the hours someone works each week, as typed: more than 0 and up to 168, every hour of
 * a week, with up to two decimal places. The limits are the app's own. It never throws.
 * @returns Whole hundredths of an hour, such as 3,750 for 37.5 hours; or the message to show
 *   beside the field, for blank text too
 */
export function readHoursPerWeek(text: string): Result<number> {
	const hours = parseHundredths(text);
	if (hours === undefined || hours <= 0 || hours > MAX_HOURS_PER_WEEK_HUNDREDTHS) {
		return { success: false, error: HOURS_PER_WEEK_MESSAGE };
	}
	return { success: true, data: hours };
}

/**
 * Reads the overtime fields on pay by the hour, whose overtime by hours is paid on the typed
 * rate. None gives no overtime, and so do a set amount of £0 and hours of 0 on every rate. Once
 * another method is picked its amount is needed: a blank set amount gets its message, and so do
 * the first rate's hours while every rate's hours are blank. A rate's multiple is needed only
 * while the rate is in use, as `readRateMultiple` says. The pensionable tick counts only on a
 * percentage of gross pay. It never throws.
 * @returns The overtime; undefined for none; or the first message in page order and its field
 */
export function readOvertime(
	entries: OvertimeEntries
): OvertimeReading<OvertimeChoice | undefined> {
	if (entries.method === 'none') {
		return { success: true, data: undefined };
	}
	const isPensionable = entries.isOnGrossPay && entries.isPensionableTicked;
	if (entries.method === 'lump-sum') {
		const amount = parsePounds(entries.amountText);
		if (!amount.success) {
			return { ...amount, field: { name: 'amount' } };
		}
		return {
			success: true,
			data:
				amount.data === 0
					? undefined
					: {
							kind: 'lump-sum',
							amountPence: amount.data,
							amountPeriod: entries.amountPeriod,
							isPensionable
						}
		};
	}
	const lines = readLines(entries.rates);
	if (!lines.success) {
		return lines;
	}
	return {
		success: true,
		data: lines.data.length === 0 ? undefined : { kind: 'hours', lines: lines.data, isPensionable }
	};
}

/**
 * Reads the overtime fields on a salary as `readOvertime` does, and for overtime by hours the
 * hours a week as well, which turn the salary into an hourly rate. They are needed only while a
 * rate is in use, as `readSalaryHoursPerWeek` says, and their message comes after the rates'.
 * It never throws.
 * @returns The overtime; undefined for none; or the first message in page order and its field
 */
export function readSalaryOvertime(
	entries: SalaryOvertimeEntries
): OvertimeReading<SalaryOvertimeChoice | undefined> {
	const overtime = readOvertime(entries);
	if (!overtime.success) {
		return overtime;
	}
	if (overtime.data?.kind !== 'hours') {
		return { success: true, data: overtime.data };
	}
	// There are lines, so a rate is in use and the hours a week are needed
	const hoursPerWeek = readHoursPerWeek(entries.hoursPerWeekText);
	if (!hoursPerWeek.success) {
		return { ...hoursPerWeek, field: { name: 'hours-per-week' } };
	}
	return { success: true, data: { ...overtime.data, hoursPerWeekHundredths: hoursPerWeek.data } };
}

/**
 * Reads one rate's hours a month: 0 to 744, the hours in a 31-day month, with up to two decimal
 * places. Blank is 0, since a rate with no hours adds nothing, except that the first rate's
 * hours get the message while every rate's hours are blank, as overtime by hours needs some. The
 * limit is the app's own. It never throws.
 * @param rate - The rate's place in `rates`, from 0
 * @returns Whole hundredths of an hour, such as 750 for 7.5 hours; or the message
 */
export function readRateHours(rates: readonly OvertimeRateTexts[], rate: number): Result<number> {
	if (rate === 0 && rates.every(({ hoursText }) => hoursText.trim() === '')) {
		return { success: false, error: OVERTIME_HOURS_MESSAGE };
	}
	return readOvertimeHours(rates[rate].hoursText);
}

/**
 * Reads how many times hourly pay a rate pays: more than 0 and up to 10, with up to two decimal
 * places. It is needed only while the rate is in use: while its hours are more than 0, or cannot
 * be read and so have a message of their own. The limits are the app's own. It never throws.
 * @returns Whole hundredths, such as 150 for 1.5 times; undefined while the rate is not in use;
 *   or the message, for blank text too
 */
export function readRateMultiple({
	hoursText,
	multipleText
}: OvertimeRateTexts): Result<number | undefined> {
	if (!isRateInUse(hoursText)) {
		return { success: true, data: undefined };
	}
	const multiple = parseHundredths(multipleText);
	if (multiple === undefined || multiple <= 0 || multiple > MAX_OVERTIME_MULTIPLE_HUNDREDTHS) {
		return { success: false, error: OVERTIME_MULTIPLE_MESSAGE };
	}
	return { success: true, data: multiple };
}

/**
 * Reads the hours a week on a salary as `readHoursPerWeek` does. They turn the salary into an
 * hourly rate for overtime by hours, so they are needed only while a rate is in use, as
 * `readRateMultiple` says. It never throws.
 * @returns Whole hundredths of an hour; undefined while no rate is in use; or the message
 */
export function readSalaryHoursPerWeek(
	rates: readonly OvertimeRateTexts[],
	text: string
): Result<number | undefined> {
	if (rates.every(({ hoursText }) => !isRateInUse(hoursText))) {
		return { success: true, data: undefined };
	}
	return readHoursPerWeek(text);
}

/**
 * Reads the rates of overtime by hours in page order, each rate's hours before its multiple.
 * @returns A line for each rate with hours, and none when no rate has any; or the first message
 *   and its field
 */
function readLines(rates: readonly OvertimeRateTexts[]): OvertimeReading<OvertimeLine[]> {
	const lines: OvertimeLine[] = [];
	for (const [rate, texts] of rates.entries()) {
		const hours = readRateHours(rates, rate);
		if (!hours.success) {
			return { ...hours, field: { name: 'hours', rate } };
		}
		const multiple = readRateMultiple(texts);
		if (!multiple.success) {
			return { ...multiple, field: { name: 'multiple', rate } };
		}
		// Once its hours read, a rate has its multiple read just when its hours are more than 0
		if (multiple.data !== undefined) {
			lines.push({ hoursPerMonthHundredths: hours.data, multipleHundredths: multiple.data });
		}
	}
	return { success: true, data: lines };
}

/** Reads overtime hours a month as `readRateHours` describes them, with blank text as 0. */
function readOvertimeHours(text: string): Result<number> {
	if (text.trim() === '') {
		return { success: true, data: 0 };
	}
	const hours = parseHundredths(text);
	if (hours === undefined || hours > MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS) {
		return { success: false, error: OVERTIME_HOURS_MESSAGE };
	}
	return { success: true, data: hours };
}

/**
 * Says whether a rate is in use, so that its multiple and the hours a week are needed: its hours
 * are more than 0, or cannot be read and so need putting right.
 */
function isRateInUse(hoursText: string): boolean {
	const hours = readOvertimeHours(hoursText);
	return !hours.success || hours.data !== 0;
}

/**
 * Gives the hourly rate a yearly salary pays for the usual hours: the salary ÷ (the hours a
 * week × 52 weeks), kept as the two numbers so that it is never rounded on its own. No source
 * sets how to turn a salary into an hourly rate for overtime, so the method is the app's own;
 * the 52 weeks follow regulation 22(2) of the National Minimum Wage Regulations 2015, which
 * shares a year's hours out by week.
 * @param yearlySalaryPence - 0 or more
 * @param hoursPerWeekHundredths - More than 0, such as 3,750 for 37.5 hours
 */
function hourlyRateFromSalary(
	yearlySalaryPence: number,
	hoursPerWeekHundredths: number
): HourlyRate {
	return { payPence: yearlySalaryPence, hoursHundredths: hoursPerWeekHundredths * WEEKS_PER_YEAR };
}

/**
 * Works out multiplier × payPence ÷ (hoursHundredths × divisor) to the nearest penny, an exact
 * half penny going up, in whole numbers alone and without BigInt. The first product can pass
 * 2^53, above which a number no longer holds every whole number, so the pay is first split by
 * the hours into a quotient and a remainder. The multiplier × the quotient ÷ the divisor gives
 * a whole part and a remainder; that remainder × the hours, plus the multiplier × the pay's
 * remainder, over the hours × the divisor, gives the rest. The sum is the one expression's
 * answer, worked exactly. Within the form's limits the second stage's products stay below
 * 1.6 × 10^15, and the first stage's stays below 2^53 while the overtime is under
 * `MAX_GROSS_PENCE` for the year; past that the overtime is billions of pounds a payday, which
 * the payroll refuses. Every argument is a whole number: the multiplier and the pay 0 or more,
 * the hours and the divisor more than 0.
 */
function multiplyDivideRoundedPence(
	multiplier: number,
	payPence: number,
	hoursHundredths: number,
	divisor: number
): number {
	const payRemainder = payPence % hoursHundredths;
	const scaled = multiplier * ((payPence - payRemainder) / hoursHundredths);
	const scaledRemainder = scaled % divisor;
	const restNumerator = scaledRemainder * hoursHundredths + multiplier * payRemainder;
	const restDenominator = hoursHundredths * divisor;
	const restRemainder = restNumerator % restDenominator;
	const wholePence =
		(scaled - scaledRemainder) / divisor + (restNumerator - restRemainder) / restDenominator;
	// What is left over is a fraction of a penny: half a penny or more goes up
	return 2 * restRemainder >= restDenominator ? wholePence + 1 : wholePence;
}
