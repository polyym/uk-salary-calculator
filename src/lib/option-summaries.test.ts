import { describe, expect, it } from 'vitest';
import {
	bonusSummary,
	overtimeSummary,
	pensionSummary,
	studentLoansSummary,
	taxCodeSummary
} from './option-summaries.ts';

describe('taxCodeSummary', () => {
	it('should say that the page works the code out for a blank field', () => {
		expect(taxCodeSummary('  ')).toBe('Blank: worked out by the page');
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
