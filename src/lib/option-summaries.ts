// What each optional section of a form shows beside its name while it is closed: the value its
// fields hold, in a few words. The labels here are the ones the fields themselves show.

import type { OvertimeEntries, OvertimeMethod } from '#lib/payroll/overtime.ts';
import type { PensionEntries, PensionType } from '#lib/payroll/pension.ts';
import type { AmountPeriod, StudentLoanPlan } from '#lib/tax-years.ts';
import { HUNDREDTHS_PER_WHOLE } from '#lib/constants.ts';
import {
	formatHundredths,
	formatPence,
	formatRateBp,
	parsePositivePounds,
	parsePounds
} from '#lib/money.ts';
import { readBonusAmount } from '#lib/payroll/bonus.ts';
import { readRateHours } from '#lib/payroll/overtime.ts';
import { readPensionRate } from '#lib/payroll/pension.ts';
import { STUDENT_LOAN_PLANS } from '#lib/payroll/student-loans.ts';

export const PENSION_TYPE_LABELS: Readonly<Record<PensionType | 'none', string>> = {
	none: 'No pension',
	'automatic-enrolment': 'Automatic enrolment',
	'employer-scheme': 'Employer scheme',
	'salary-sacrifice': 'Salary sacrifice',
	'personal-pension': 'Personal pension'
};

export const OVERTIME_METHOD_LABELS: Readonly<Record<OvertimeMethod, string>> = {
	none: 'None',
	hours: 'Hours at a higher rate',
	'lump-sum': 'A set amount'
};

/** Names how often an amount comes, as a choice shows it. In a sentence it is put in lower case. */
export const AMOUNT_PERIOD_LABELS: Readonly<Record<AmountPeriod, string>> = {
	yearly: 'A year',
	monthly: 'A month',
	'four-weekly': 'Every four weeks',
	'two-weekly': 'Every two weeks',
	weekly: 'A week'
};

export const POSTGRADUATE_LOAN_LABEL = 'Postgraduate loan';

const NOTHING_CHOSEN = 'None';

const LOAN_LIST_FORMAT = new Intl.ListFormat('en-GB');

/**
 * Sums up the tax code field.
 * @param text - The field's text as typed
 * @returns The text in capitals, whether or not it reads as a code, or that the page works the
 *   code out when the field is blank
 */
export function taxCodeSummary(text: string): string {
	const trimmed = text.trim();
	return trimmed === '' ? 'Blank: worked out by the page' : trimmed.toUpperCase();
}

/**
 * Sums up the loans ticked.
 * @param plans - The undergraduate plans ticked, in any order
 * @returns The loans' names as a list in the order the boxes come, such as "Plan 2 and
 *   postgraduate loan", or "None"
 */
export function studentLoansSummary(
	plans: readonly StudentLoanPlan[],
	hasPostgraduateLoan: boolean
): string {
	const names = STUDENT_LOAN_PLANS.filter(({ plan }) => plans.includes(plan)).map(
		({ label }) => label
	);
	if (hasPostgraduateLoan) {
		names.push(POSTGRADUATE_LOAN_LABEL.toLowerCase());
	}
	return names.length === 0 ? NOTHING_CHOSEN : LOAN_LIST_FORMAT.format(names);
}

/**
 * Sums up the pension fields.
 * @returns "None" for no pension. Otherwise the type's name, followed by the percentage or by
 *   the fixed amount and how often it comes, such as "Employer scheme, 5%" or "Personal pension,
 *   £200.00 a month". While that field does not read as a percentage, or as an amount more
 *   than £0, the type's name alone
 */
export function pensionSummary({
	type,
	contributionKind,
	rateText,
	amountText,
	amountPeriod
}: Pick<
	PensionEntries,
	'type' | 'contributionKind' | 'rateText' | 'amountText' | 'amountPeriod'
>): string {
	if (type === 'none') {
		return NOTHING_CHOSEN;
	}
	const label = PENSION_TYPE_LABELS[type];
	if (contributionKind === 'percentage') {
		const rate = readPensionRate(rateText);
		return rate.success ? `${label}, ${formatRateBp(rate.data)}` : label;
	}
	const amount = parsePositivePounds(amountText);
	return amount.success ? `${label}, ${amountEachPeriod(amount.data, amountPeriod)}` : label;
}

/**
 * Sums up the bonus field.
 * @param amountText - The field's text as typed
 * @returns "None" for a blank field or £0, the amount such as "£2,000.00" when it reads as one,
 *   and otherwise the text as typed
 */
export function bonusSummary(amountText: string): string {
	const amount = readBonusAmount(amountText);
	if (!amount.success) {
		return amountText.trim();
	}
	return amount.data === 0 ? NOTHING_CHOSEN : formatPence(amount.data);
}

/**
 * Sums up the overtime fields.
 * @returns "None" for no overtime, and for 0 hours or a set amount of £0, which the form reads
 *   as none. For overtime by hours, every rate's hours added up, such as "14 hours a month", and
 *   for a set amount, the amount and how often it comes, such as "£100.00 a week". While those
 *   fields do not read as hours or an amount, the method's name
 */
export function overtimeSummary({
	method,
	rates,
	amountText,
	amountPeriod
}: Pick<OvertimeEntries, 'method' | 'rates' | 'amountText' | 'amountPeriod'>): string {
	const label = OVERTIME_METHOD_LABELS[method];
	if (method === 'hours') {
		let totalHundredths = 0;
		for (const index of rates.keys()) {
			const hours = readRateHours(rates, index);
			if (!hours.success) {
				return label;
			}
			totalHundredths += hours.data;
		}
		if (totalHundredths === 0) {
			return NOTHING_CHOSEN;
		}
		const hoursWord = totalHundredths === HUNDREDTHS_PER_WHOLE ? 'hour' : 'hours';
		return `${formatHundredths(totalHundredths)} ${hoursWord} a month`;
	}
	if (method === 'lump-sum') {
		const amount = parsePounds(amountText);
		if (!amount.success) {
			return label;
		}
		return amount.data === 0 ? NOTHING_CHOSEN : amountEachPeriod(amount.data, amountPeriod);
	}
	return label;
}

/** Gives an amount with how often it comes, such as "£200.00 a month". */
function amountEachPeriod(amountPence: number, amountPeriod: AmountPeriod): string {
	return `${formatPence(amountPence)} ${AMOUNT_PERIOD_LABELS[amountPeriod].toLowerCase()}`;
}
