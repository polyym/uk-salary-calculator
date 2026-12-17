// The messages that the app's checks show a visitor live in this module, so their
// wording is read and changed in one place.

export const AMOUNT_MISSING_MESSAGE = 'Enter an amount in pounds.';

export const AMOUNT_FORMAT_MESSAGE = 'Enter the amount as a number, such as 32,000 or 2,500.50.';

export const AMOUNT_ZERO_MESSAGE = 'Enter an amount more than £0.';

/**
 * Asks for a whole payday, or none, when the date field holds part of a date or a year
 * past 9999.
 */
export const PAYDAY_DATE_MESSAGE = 'Enter the whole date, such as 6 April 2026, or leave it blank.';

export const TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE =
	'A tax code starting with S is for Scotland. Choose Scotland under "Where you pay income tax", or take the S off the code.';

/**
 * Turns away a code that does not start with S, other than NT and the standard emergency code,
 * while Scotland is chosen.
 */
export const TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE =
	'A tax code for Scotland starts with S, such as S1257L, unless it is the standard emergency code, such as 1257L M1. Add the S, or choose England, Wales or Northern Ireland under "Where you pay income tax".';

export const TAX_CODE_LETTER_O_MESSAGE = 'Tax codes use the number zero, not the letter O.';

/** Shows how to write a pension percentage that is blank, not a number, or out of range. */
export const PENSION_RATE_MESSAGE =
	'Enter a percentage more than 0 and up to 100, such as 5 or 5.25.';

export const PENSION_OVER_PAY_MESSAGE =
	'The pension is more than the pay on a payday. Enter a smaller pension.';

export const PENSION_OVER_TAKE_HOME_MESSAGE =
	'The pension leaves less than nothing to take home on a payday. Enter a smaller pension.';

/**
 * Shows how to write overtime hours a month that are not a number from 0 to 744, and asks for
 * them when overtime by hours is picked with every rate's hours left blank.
 */
export const OVERTIME_HOURS_MESSAGE = 'Enter hours a month from 0 to 744, such as 10 or 7.5.';

/** Shows how to write an overtime multiple of hourly pay that is blank or out of range. */
export const OVERTIME_MULTIPLE_MESSAGE =
	'Enter how many times your hourly pay, more than 0 and up to 10, such as 1.5.';

/** Shows how to write hours a week that are blank, not a number, or out of range. */
export const HOURS_PER_WEEK_MESSAGE = 'Enter hours a week more than 0 and up to 168, such as 37.5.';

export const REQUIRED_SALARY_PENSION_MESSAGE =
	'This calculator cannot find the salary with this pension, because over part of the range take-home pay falls as the salary rises.';

/**
 * Turns away a search for the salary that gives a take-home target, with a pension under which
 * take-home pay rises so slowly with the salary that the search would try too many salaries to
 * answer in about a second.
 */
export const REQUIRED_SALARY_SCAN_MESSAGE =
	'This calculator cannot find the salary with this pension, because take-home pay rises too slowly as the salary rises. Try a smaller pension percentage.';

/**
 * Names the largest amount a money field accepts.
 * @param limitText - The limit as formatted money, such as £10,000,000.00
 */
export function amountTooLargeMessage(limitText: string): string {
	return `Enter an amount up to ${limitText}.`;
}

/**
 * Turns away a salary, overtime and bonus that together pass the most the calculator takes for
 * a year.
 * @param limitText - The limit as formatted money, such as £10,000,000.00
 */
export function payCapMessage(limitText: string): string {
	return `Salary, overtime and bonus come to more than ${limitText} for the year. Enter smaller amounts.`;
}

/**
 * Asks for the letter that a tax code made of a number alone lacks.
 * @param isScottish - True to give an example that starts with S, as a Scottish taxpayer's code
 *   does
 */
export function taxCodeLetterMissingMessage(isScottish: boolean): string {
	return `Add the letter that follows the number, such as ${isScottish ? 'S1257L' : '1257L'}.`;
}

/**
 * Shows how to write a tax code that the code pattern rejects for any other reason.
 * @param isScottish - True to give the examples the form takes while Scotland is chosen: codes
 *   that start with S, and the standard emergency code, which has no S in Scotland either
 */
export function taxCodeFormatMessage(isScottish: boolean): string {
	const examples = isScottish ? 'S1257L, SK475, SBR or 1257L M1' : '1257L, K475, BR or 1257L M1';
	return `Enter the tax code as it appears on your payslip, such as ${examples}.`;
}

/**
 * Says that a D code has no rate in the tax year's bands for the nation chosen.
 * @param digit - The digit after the D, such as 2 for D2 or 4 for SD4
 * @param isScottish - True to name the code with its S, and Scotland
 */
export function noSuchDCodeMessage(digit: number, isScottish: boolean): string {
	return isScottish
		? `There is no SD${String(digit)} code for Scotland.`
		: `There is no D${String(digit)} code for England, Wales or Northern Ireland.`;
}

/**
 * Says that no salary up to the most the calculator takes for a year gives the take-home pay
 * asked for.
 * @param limitText - The limit in whole pounds, such as £10,000,000
 */
export function requiredSalaryNoAnswerMessage(limitText: string): string {
	return `No salary up to ${limitText} a year gives this take-home pay with these options.`;
}

/**
 * Names the job a message is about, on a page that works out two jobs, each with its own fields
 * and payroll year.
 * @param jobNumber - The job's number on the page, 1 or 2
 */
export function jobMessage(jobNumber: number, message: string): string {
	return `Job ${String(jobNumber)}: ${message}`;
}
