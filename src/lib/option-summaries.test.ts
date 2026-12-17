import type { PayFrequency } from './tax-years.ts';
import { describe, expect, it } from 'vitest';
import { calculateTakeHome } from './calculators/results.ts';
import {
	bonusSummary,
	overtimeSummary,
	pensionSummary,
	resultsSummary,
	salaryRangeSummary,
	studentLoansSummary,
	taxCodeSummary
} from './option-summaries.ts';
import { TAX_YEARS } from './tax-years.ts';
import { must, mustSucceed } from './testing.ts';

describe('taxCodeSummary', () => {
	it('should say that the page works the code out for a blank field', () => {
		expect(taxCodeSummary('  ')).toBe('Worked out by the page');
	});

	it('should give the text in capitals with no outer white space', () => {
		expect(taxCodeSummary(' 1257l m1 ')).toBe('1257L M1');
	});

	it('should give text that is not a code as it stands', () => {
		expect(taxCodeSummary('12x7')).toBe('12X7');
	});
});

describe('studentLoansSummary', () => {
	it('should give None with no box ticked', () => {
		expect(studentLoansSummary([], false)).toBe('None');
	});

	it('should name one plan', () => {
		expect(studentLoansSummary(['plan-2'], false)).toBe('Plan 2');
	});

	it('should name the postgraduate loan alone', () => {
		expect(studentLoansSummary([], true)).toBe('postgraduate loan');
	});

	it('should list the plans in the order of their boxes, whatever order they were ticked in', () => {
		expect(studentLoansSummary(['plan-5', 'plan-1'], true)).toBe(
			'Plan 1, Plan 5 and postgraduate loan'
		);
	});
});

describe('pensionSummary', () => {
	const entries: Parameters<typeof pensionSummary>[0] = {
		type: 'employer-scheme',
		contributionKind: 'percentage',
		rateText: '5.25',
		amountText: '200',
		amountPeriod: 'two-weekly'
	};

	it('should give None for no pension, whatever is typed', () => {
		expect(pensionSummary({ ...entries, type: 'none' })).toBe('None');
	});

	it('should give the type and the percentage', () => {
		expect(pensionSummary(entries)).toBe('Employer scheme, 5.25%');
	});

	it('should give the type alone while the percentage does not read', () => {
		expect(pensionSummary({ ...entries, rateText: '' })).toBe('Employer scheme');
	});

	it('should give the type, the fixed amount and how often it comes', () => {
		expect(pensionSummary({ ...entries, contributionKind: 'fixed' })).toBe(
			'Employer scheme, £200.00 every two weeks'
		);
	});

	it('should give the type alone while the fixed amount does not read', () => {
		expect(pensionSummary({ ...entries, contributionKind: 'fixed', amountText: 'lots' })).toBe(
			'Employer scheme'
		);
	});

	it('should give the type alone for a fixed amount of £0, which the form turns away', () => {
		expect(pensionSummary({ ...entries, contributionKind: 'fixed', amountText: '0' })).toBe(
			'Employer scheme'
		);
	});
});

describe('bonusSummary', () => {
	it('should give None for a blank field', () => {
		expect(bonusSummary('')).toBe('None');
	});

	it('should give None for a bonus of £0', () => {
		expect(bonusSummary('0')).toBe('None');
	});

	it('should give the amount in pounds and pence', () => {
		expect(bonusSummary('2,000')).toBe('£2,000.00');
	});

	it('should give text that is not an amount as typed', () => {
		expect(bonusSummary(' five hundred ')).toBe('five hundred');
	});
});

describe('overtimeSummary', () => {
	const entries: Parameters<typeof overtimeSummary>[0] = {
		method: 'hours',
		rates: [
			{ hoursText: '10', multipleText: '1.5' },
			{ hoursText: '4.5', multipleText: '2' }
		],
		amountText: '100',
		amountPeriod: 'weekly'
	};

	it('should give None for no overtime, whatever is typed', () => {
		expect(overtimeSummary({ ...entries, method: 'none' })).toBe('None');
	});

	it("should add up every rate's hours", () => {
		expect(overtimeSummary(entries)).toBe('14.5 hours a month');
	});

	it('should count a rate with blank hours as none', () => {
		expect(
			overtimeSummary({
				...entries,
				rates: [
					{ hoursText: '1', multipleText: '1.5' },
					{ hoursText: '', multipleText: '2' }
				]
			})
		).toBe('1 hour a month');
	});

	it('should name the method while every rate has blank hours', () => {
		expect(
			overtimeSummary({
				...entries,
				rates: [
					{ hoursText: '', multipleText: '1.5' },
					{ hoursText: '', multipleText: '2' }
				]
			})
		).toBe('Hours at a higher rate');
	});

	it('should give None for 0 hours, which the form reads as no overtime', () => {
		expect(
			overtimeSummary({
				...entries,
				rates: [
					{ hoursText: '0', multipleText: '1.5' },
					{ hoursText: '', multipleText: '2' }
				]
			})
		).toBe('None');
	});

	it("should name the method while a rate's hours do not read", () => {
		expect(
			overtimeSummary({
				...entries,
				rates: [
					{ hoursText: '10', multipleText: '1.5' },
					{ hoursText: 'x', multipleText: '2' }
				]
			})
		).toBe('Hours at a higher rate');
	});

	it('should give a set amount and how often it comes', () => {
		expect(overtimeSummary({ ...entries, method: 'lump-sum' })).toBe('£100.00 a week');
	});

	it('should give None for a set amount of £0, which the form reads as no overtime', () => {
		expect(overtimeSummary({ ...entries, method: 'lump-sum', amountText: '0' })).toBe('None');
	});

	it('should name the method while the set amount does not read', () => {
		expect(overtimeSummary({ ...entries, method: 'lump-sum', amountText: '' })).toBe(
			'A set amount'
		);
	});
});

describe('resultsSummary', () => {
	// £36,000 paid monthly in 2026 to 2027, which the tests of calculateTakeHome work by hand: most
	// payslips take home £3,000.00 less £390.40 of tax and £156.16 of NI, and the year takes home
	// £36,000.00 less £4,684.00 and £1,873.92
	const taxYear = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));
	const results = mustSucceed(
		calculateTakeHome({ yearlySalaryPence: 3_600_000, payFrequency: 'monthly', taxYear })
	);

	it('should give the payslip, the year and the tax code, each in one piece', () => {
		expect(resultsSummary(results, 'monthly').split(' ')).toEqual([
			'£2,453.44\u{A0}a\u{A0}month,',
			'£29,442.08\u{A0}a\u{A0}year,',
			'tax\u{A0}code\u{A0}1257L'
		]);
	});

	// The same results, as the pay frequency changes the words alone
	it.for<[PayFrequency, string]>([
		['four-weekly', 'every\u{A0}four\u{A0}weeks,'],
		['two-weekly', 'every\u{A0}two\u{A0}weeks,'],
		['weekly', 'a\u{A0}week,']
	])('should say how often a %s payslip comes', ([payFrequency, words]) => {
		expect(resultsSummary(results, payFrequency)).toContain(`£2,453.44\u{A0}${words} `);
	});
});

describe('salaryRangeSummary', () => {
	it('should give the lowest and the highest salary, in whatever order they come', () => {
		expect(salaryRangeSummary([3_000_000, 10_000_000, 2_000_000])).toBe('£20,000 to £100,000');
	});
});
