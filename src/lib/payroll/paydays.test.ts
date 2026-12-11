import type { PayFrequency } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	findPaydays,
	formatPaydayDate,
	formatTaxPeriod,
	formatTaxPeriods,
	pickedPaydayNumber,
	type ExtraPayday
} from './paydays.ts';

describe('findPaydays', () => {
	// Counted from the year's first payday. On a four-weekly cycle first paid on
	// Monday 6 April 2026, Monday 4 May 2026 is week 8 and Monday 1 June 2026 is
	// week 12, not weeks 4 and 8 as CWG2 2026 to 2027 paragraph 1.7's date ranges
	// would have it
	it.for<{ payFrequency: PayFrequency; tableNumbers: number[] }>([
		{
			payFrequency: 'weekly',
			tableNumbers: [
				1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25,
				26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 47, 48,
				49, 50, 51, 52
			]
		},
		{
			payFrequency: 'two-weekly',
			tableNumbers: [
				2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, 44, 46, 48,
				50, 52
			]
		},
		{
			payFrequency: 'four-weekly',
			tableNumbers: [4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52]
		},
		{ payFrequency: 'monthly', tableNumbers: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }
	])(
		'should number the $payFrequency paydays by count from the first',
		({ payFrequency, tableNumbers }) => {
			expect(findPaydays(payFrequency, 2026, '2026-04-06').tableNumbers).toEqual(tableNumbers);
		}
	);

	it('should give weekly pay no extra payday without a payday date', () => {
		expect(findPaydays('weekly', 2026).extraPayday).toBeUndefined();
	});

	it('should give monthly pay no extra payday, whatever the date', () => {
		expect(findPaydays('monthly', 2026, '2026-04-06').extraPayday).toBeUndefined();
	});

	// Worked from the tax week definition in CWG2 2026 to 2027 ("Terms used in this
	// guide", paragraphs 1.7 and 1.13); HMRC publishes no list of extra paydays.
	// 2027 to 2028 is not offered, but holds 29 February, so its week 53 is two days.
	it.for<{
		startYear: number;
		paydayDate: string;
		payFrequency: Exclude<PayFrequency, 'monthly'>;
		paydays: number;
		extraPayday?: ExtraPayday;
	}>([
		// Monday 6 April 2026
		{
			startYear: 2026,
			paydayDate: '2026-04-06',
			payFrequency: 'weekly',
			paydays: 53,
			extraPayday: { date: '2027-04-05', weekNumber: 53 }
		},
		{
			startYear: 2026,
			paydayDate: '2026-04-06',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2027-04-05', weekNumber: 54 }
		},
		{
			startYear: 2026,
			paydayDate: '2026-04-06',
			payFrequency: 'four-weekly',
			paydays: 14,
			extraPayday: { date: '2027-04-05', weekNumber: 56 }
		},
		// A later payday of the same cycles: Monday 22 March 2027 and Monday 8 March 2027
		{
			startYear: 2026,
			paydayDate: '2027-03-22',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2027-04-05', weekNumber: 54 }
		},
		{
			startYear: 2026,
			paydayDate: '2027-03-08',
			payFrequency: 'four-weekly',
			paydays: 14,
			extraPayday: { date: '2027-04-05', weekNumber: 56 }
		},
		// An earlier payday, 14 days before Monday 6 April 2026 and before the clocks change
		{
			startYear: 2026,
			paydayDate: '2026-03-23',
			payFrequency: 'weekly',
			paydays: 53,
			extraPayday: { date: '2027-04-05', weekNumber: 53 }
		},
		{
			startYear: 2026,
			paydayDate: '2026-03-23',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2027-04-05', weekNumber: 54 }
		},
		// 42 days before Saturday 6 April 2024, across 29 February 2024
		{
			startYear: 2024,
			paydayDate: '2024-02-24',
			payFrequency: 'weekly',
			paydays: 53,
			extraPayday: { date: '2025-04-05', weekNumber: 53 }
		},
		{
			startYear: 2024,
			paydayDate: '2024-02-24',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2025-04-05', weekNumber: 54 }
		},
		// The same two dates belong to four-weekly cycles first paid on Monday 20 April
		// 2026 and Saturday 20 April 2024, so % must not leave the remainder negative
		{ startYear: 2026, paydayDate: '2026-03-23', payFrequency: 'four-weekly', paydays: 13 },
		{ startYear: 2024, paydayDate: '2024-02-24', payFrequency: 'four-weekly', paydays: 13 },
		// Wednesday 10 March 2027 is on a four-weekly cycle first paid on Wednesday 7 April
		// 2027, a remainder of 1, where a remainder taken without its sign gives 27
		{
			startYear: 2027,
			paydayDate: '2027-03-10',
			payFrequency: 'four-weekly',
			paydays: 14,
			extraPayday: { date: '2028-04-05', weekNumber: 56 }
		},
		// First paid on Tuesday 7 April 2026, Sunday 19 April 2026 or Sunday 3 May 2026
		{ startYear: 2026, paydayDate: '2026-04-07', payFrequency: 'weekly', paydays: 52 },
		{ startYear: 2026, paydayDate: '2026-04-07', payFrequency: 'two-weekly', paydays: 26 },
		{ startYear: 2026, paydayDate: '2026-04-07', payFrequency: 'four-weekly', paydays: 13 },
		{ startYear: 2026, paydayDate: '2026-04-19', payFrequency: 'two-weekly', paydays: 26 },
		{ startYear: 2026, paydayDate: '2026-05-03', payFrequency: 'four-weekly', paydays: 13 },
		// Monday 13 April 2026 shares its weekday with Monday 6 April 2026 but is on the
		// other two-weekly cycle, so a weekday alone cannot decide
		{ startYear: 2026, paydayDate: '2026-04-13', payFrequency: 'two-weekly', paydays: 26 },
		// Monday 6 April 2026 is in the next tax year, so 2025 to 2026 is first paid on Monday 7 April 2025
		{ startYear: 2025, paydayDate: '2026-04-06', payFrequency: 'weekly', paydays: 52 },
		// Tuesday 6 April 2027 and Wednesday 7 April 2027 reach week 53 on 4 or 5 April 2028
		{
			startYear: 2027,
			paydayDate: '2027-04-06',
			payFrequency: 'weekly',
			paydays: 53,
			extraPayday: { date: '2028-04-04', weekNumber: 53 }
		},
		{
			startYear: 2027,
			paydayDate: '2027-04-06',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2028-04-04', weekNumber: 54 }
		},
		{
			startYear: 2027,
			paydayDate: '2027-04-06',
			payFrequency: 'four-weekly',
			paydays: 14,
			extraPayday: { date: '2028-04-04', weekNumber: 56 }
		},
		{
			startYear: 2027,
			paydayDate: '2027-04-07',
			payFrequency: 'weekly',
			paydays: 53,
			extraPayday: { date: '2028-04-05', weekNumber: 53 }
		},
		{
			startYear: 2027,
			paydayDate: '2027-04-07',
			payFrequency: 'two-weekly',
			paydays: 27,
			extraPayday: { date: '2028-04-05', weekNumber: 54 }
		},
		{
			startYear: 2027,
			paydayDate: '2027-04-07',
			payFrequency: 'four-weekly',
			paydays: 14,
			extraPayday: { date: '2028-04-05', weekNumber: 56 }
		},
		// Thursday 8 April 2027 is one day too late
		{ startYear: 2027, paydayDate: '2027-04-08', payFrequency: 'weekly', paydays: 52 },
		{ startYear: 2027, paydayDate: '2027-04-08', payFrequency: 'two-weekly', paydays: 26 },
		{ startYear: 2027, paydayDate: '2027-04-08', payFrequency: 'four-weekly', paydays: 13 }
	])(
		'should find $paydays $payFrequency paydays from 6 April $startYear, given a payday on $paydayDate',
		({ startYear, paydayDate, payFrequency, paydays, extraPayday }) => {
			const calendar = findPaydays(payFrequency, startYear, paydayDate);
			const extraPaydays = calendar.extraPayday === undefined ? 0 : 1;
			expect({
				paydays: calendar.tableNumbers.length + extraPaydays,
				extraPayday: calendar.extraPayday
			}).toEqual({ paydays, extraPayday });
		}
	);
});

describe('pickedPaydayNumber', () => {
	// The list starts at the last ordinary payday, and a pick the year no longer has goes back to
	// it. From Monday 6 April 2026 weekly and four-weekly pay have an extra payday in 2026 to 2027,
	// the 53rd or 14th, and without a date none. An ordinary payday's number never lands on the
	// extra payday, nor the extra payday on an ordinary one, since the extra payday is taxed alone:
	// weekly payday 14 on four-weekly pay goes back to payday 13, not to the extra 14th
	it.for<{
		row: string;
		payFrequency: PayFrequency;
		paydayDate?: string;
		pick?: number | 'extra';
		paydayNumber: number;
	}>([
		{
			row: 'no pick on weekly pay with an extra payday',
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			paydayNumber: 52
		},
		// The other numbered picks land on the last ordinary payday, where a refused pick goes
		// too, so only this row fails when a pick is ignored
		{ row: 'payday 6 on monthly pay', payFrequency: 'monthly', pick: 6, paydayNumber: 6 },
		{
			row: 'payday 13 on four-weekly pay',
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			pick: 13,
			paydayNumber: 13
		},
		{
			row: 'payday 14 on four-weekly pay',
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			pick: 14,
			paydayNumber: 13
		},
		{
			row: 'the extra payday on four-weekly pay',
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			pick: 'extra',
			paydayNumber: 14
		},
		{
			row: 'the extra payday on weekly pay with no date',
			payFrequency: 'weekly',
			pick: 'extra',
			paydayNumber: 52
		}
	])(
		'should point $row at payday $paydayNumber',
		({ payFrequency, paydayDate, pick, paydayNumber }) => {
			expect(pickedPaydayNumber(findPaydays(payFrequency, 2026, paydayDate), pick)).toBe(
				paydayNumber
			);
		}
	);
});

describe('formatPaydayDate', () => {
	// Node 26 with ICU 78 puts a comma after the weekday; browsers can differ. In the
	// New York run, midnight UTC on 5 April is still 4 April unless the formatter uses UTC
	it('should write the extra payday of 2026 to 2027 in words', () => {
		expect(formatPaydayDate('2027-04-05')).toBe('Monday, 5 April 2027');
	});
});

describe('formatTaxPeriod', () => {
	// CWG2 2026 to 2027 paragraph 1.7: monthly pay is numbered by tax month and the others by
	// table week, so two-weekly payday 6 is week 12; paragraph 1.13 gives weekly pay's extra
	// payday week 53
	it.for<{ payFrequency: PayFrequency; taxPeriod: number; text: string }>([
		{ payFrequency: 'monthly', taxPeriod: 4, text: 'month 4' },
		{ payFrequency: 'two-weekly', taxPeriod: 12, text: 'week 12' },
		{ payFrequency: 'weekly', taxPeriod: 53, text: 'week 53' }
	])(
		'should name $payFrequency tax period $taxPeriod as $text',
		({ payFrequency, taxPeriod, text }) => {
			expect(formatTaxPeriod(payFrequency, taxPeriod)).toBe(text);
		}
	);
});

describe('formatTaxPeriods', () => {
	// CWG2 2026 to 2027 paragraph 1.7 numbers a two-weekly payday by its table week, and
	// paragraph 1.13 gives the extra paydays weeks 53, 54 and 56.
	// Paydays in a row are one apart on weekly and monthly pay, two apart on two-weekly pay
	// and four apart on four-weekly pay, and the extra payday comes next after week 52
	it.for<{ payFrequency: PayFrequency; taxPeriods: number[]; text: string }>([
		{ payFrequency: 'monthly', taxPeriods: [4], text: 'month 4' },
		{
			payFrequency: 'monthly',
			taxPeriods: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
			text: 'month 2 to month 12'
		},
		{
			payFrequency: 'weekly',
			taxPeriods: Array.from({ length: 53 }, (element, index) => index + 1),
			text: 'week 1 to week 53'
		},
		{ payFrequency: 'two-weekly', taxPeriods: [48, 50, 52, 54], text: 'week 48 to week 54' },
		{ payFrequency: 'four-weekly', taxPeriods: [44, 48, 52, 56], text: 'week 44 to week 56' },
		{
			payFrequency: 'weekly',
			taxPeriods: [1, 3, 4, 5, 9],
			text: 'week 1, week 3 to week 5 and week 9'
		},
		{ payFrequency: 'two-weekly', taxPeriods: [2, 6], text: 'week 2 and week 6' }
	])('should name $payFrequency paydays as $text', ({ payFrequency, taxPeriods, text }) => {
		expect(formatTaxPeriods(payFrequency, taxPeriods)).toBe(text);
	});

	it('should give an empty text for no paydays', () => {
		expect(formatTaxPeriods('monthly', [])).toBe('');
	});
});
