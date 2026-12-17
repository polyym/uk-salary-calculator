import type { PayFrequency } from './tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	ADSENSE_PUBLISHER_ID,
	ADVERT_SLOT_ID,
	CODE_STEP_FALL_PENCE,
	CONTACT_EMAIL,
	DAYS_IN_52_WEEKS,
	DEFAULT_HOURS_PER_WEEK_HUNDREDTHS,
	DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS,
	FULL_RATE_BP,
	GAIN_UNITS_PER_WHOLE,
	HUNDREDTHS_PER_WHOLE,
	ISO_DATE_LENGTH,
	LATEST_PAYDAY_DATE,
	LOAN_ROUNDING_FALL_PENCE,
	MAX_GROSS_PENCE,
	MAX_HOURS_PER_WEEK_HUNDREDTHS,
	MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS,
	MAX_OVERTIME_MULTIPLE_HUNDREDTHS,
	MAX_REQUIRED_SALARY_SCAN_POUNDS,
	MONTHLY_FREE_PAY_BLOCK_PENCE,
	MONTHS_PER_YEAR,
	MS_PER_DAY,
	NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH,
	OVERRIDING_LIMIT_BP,
	PAY_CYCLE_DAYS,
	PAYDAY_ROUNDING_FALL_PENCE,
	PAYDAYS_PER_YEAR,
	PAYE_UNITS_PER_PENNY,
	PENCE_PER_POUND,
	PRIVACY_UPDATED_DATE,
	SHARE_STEP_BP,
	SITE_URL,
	TAX_CODE_BLOCK_SIZE,
	TAX_CODE_RANGE_TOP_PENCE,
	TAX_CODE_UNIT_PENCE,
	TAX_TABLE_MONTHS,
	TAX_TABLE_WEEKS,
	TENTHS_PER_PENNY,
	TERMS_UPDATED_DATE,
	WEEKLY_FREE_PAY_BLOCK_PENCE,
	WEEKS_PER_YEAR
} from './constants.ts';

describe('ADSENSE_PUBLISHER_ID', () => {
	// The form Google gives an account number in. /ads.txt takes the "ca-" off the front
	it('should be ca-pub- and 16 digits', () => {
		expect(ADSENSE_PUBLISHER_ID).toMatch(/^ca-pub-\d{16}$/);
	});
});

describe('ADVERT_SLOT_ID', () => {
	// The form AdSense gives an ad unit's number in. An empty value fails, so that the site cannot
	// pass its checks before the unit exists
	it('should be digits only', () => {
		expect(ADVERT_SLOT_ID).toMatch(/^\d+$/);
	});
});

describe('CONTACT_EMAIL', () => {
	it("should be an address at the site's own domain", () => {
		expect(CONTACT_EMAIL.split('@')).toEqual(['hello', new URL(SITE_URL).hostname]);
	});
});

describe('the dates the Terms and Privacy pages last changed', () => {
	// A day with no leading zero, a month's full name and a four-digit year, as the pages print
	// a date: 17 December 2026
	it.for<{ page: string; updatedDate: string }>([
		{ page: 'Terms', updatedDate: TERMS_UPDATED_DATE },
		{ page: 'Privacy', updatedDate: PRIVACY_UPDATED_DATE }
	])("should write the $page page's date as a day, a month and a year", ({ updatedDate }) => {
		expect(updatedDate).toMatch(
			/^(?:[1-9]|[12]\d|3[01]) (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4}$/
		);
	});
});

describe('MAX_GROSS_PENCE', () => {
	it('should keep the largest product of pay and a rate exact', () => {
		// The PAYE tax routine multiplies ten-thousandths of a pound by a rate in basis points
		expect(MAX_GROSS_PENCE * FULL_RATE_BP * PAYE_UNITS_PER_PENNY).toBeLessThan(
			Number.MAX_SAFE_INTEGER
		);
	});
});

describe('SHARE_STEP_BP', () => {
	it('should divide a full rate into whole steps', () => {
		expect(FULL_RATE_BP % SHARE_STEP_BP).toBe(0);
	});
});

describe('OVERRIDING_LIMIT_BP', () => {
	it('should be half of a full rate', () => {
		// Regulation 2 of the Income Tax (Pay As You Earn) Regulations 2003: 50% of pay
		expect(OVERRIDING_LIMIT_BP * 2).toBe(FULL_RATE_BP);
	});
});

describe('PAYE_UNITS_PER_PENNY', () => {
	it('should hold four decimal places of a pound', () => {
		// Definitions 9 and 11 of HMRC's Specification for PAYE Tax Table Routines v24.0
		expect(PAYE_UNITS_PER_PENNY * PENCE_PER_POUND).toBe(10_000);
	});
});

describe('LATEST_PAYDAY_DATE', () => {
	it('should be the last date with a four-digit year', () => {
		// The ISO form writes a year past 9999 with a sign and six digits
		expect(new Date(Date.parse(LATEST_PAYDAY_DATE) + MS_PER_DAY).toISOString()).toBe(
			'+010000-01-01T00:00:00.000Z'
		);
	});

	it('should be written in the form a date is cut to', () => {
		expect(LATEST_PAYDAY_DATE).toHaveLength(ISO_DATE_LENGTH);
	});
});

describe('PAYDAYS_PER_YEAR', () => {
	it.for<{ payFrequency: Exclude<PayFrequency, 'weekly' | 'monthly'>; weeks: number }>([
		{ payFrequency: 'two-weekly', weeks: 2 },
		{ payFrequency: 'four-weekly', weeks: 4 }
	])(
		'should give $payFrequency pay one payday for every $weeks weekly ones',
		({ payFrequency, weeks }) => {
			expect(weeks * PAYDAYS_PER_YEAR[payFrequency]).toBe(PAYDAYS_PER_YEAR.weekly);
		}
	);

	// Hourly pay makes a year of 52 weeks' pay, which weekly paydays pay back a week at a time
	it('should give weekly pay one payday for each week of the year', () => {
		expect(PAYDAYS_PER_YEAR.weekly).toBe(WEEKS_PER_YEAR);
	});

	// Overtime by hours pays its hours a month × 12 over the year's paydays, so that each
	// monthly payday pays one month's hours
	it('should give monthly pay one payday for each month of the year', () => {
		expect(PAYDAYS_PER_YEAR.monthly).toBe(MONTHS_PER_YEAR);
	});

	// The last ordinary payday falls on table week 52 or table month 12, where free pay and the
	// bands reach the whole year's
	it.for<{ payFrequency: Extract<PayFrequency, 'weekly' | 'monthly'>; tablePeriods: number }>([
		{ payFrequency: 'weekly', tablePeriods: TAX_TABLE_WEEKS },
		{ payFrequency: 'monthly', tablePeriods: TAX_TABLE_MONTHS }
	])(
		'should end $payFrequency pay on the last period of its tax table',
		({ payFrequency, tablePeriods }) => {
			expect(PAYDAYS_PER_YEAR[payFrequency]).toBe(tablePeriods);
		}
	);
});

describe('HUNDREDTHS_PER_WHOLE', () => {
	it('should make 100% in hundredths a full rate in basis points', () => {
		expect(100 * HUNDREDTHS_PER_WHOLE).toBe(FULL_RATE_BP);
	});
});

describe('overtime limits', () => {
	// 744 hours a month is every hour of a 31-day month, and 168 hours a week every hour of a week
	it('should allow every hour of a 31-day month', () => {
		expect(MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS).toBe(31 * 24 * HUNDREDTHS_PER_WHOLE);
	});

	it('should allow every hour of a week', () => {
		expect(MAX_HOURS_PER_WEEK_HUNDREDTHS).toBe(7 * 24 * HUNDREDTHS_PER_WHOLE);
	});

	it('should start the hours a week inside the limits the field accepts', () => {
		expect(DEFAULT_HOURS_PER_WEEK_HUNDREDTHS).toBeGreaterThan(0);
		expect(DEFAULT_HOURS_PER_WEEK_HUNDREDTHS).toBeLessThanOrEqual(MAX_HOURS_PER_WEEK_HUNDREDTHS);
	});

	it.for(DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS)(
		'should start an overtime rate at %i hundredths, inside the limits the field accepts',
		(multipleHundredths) => {
			expect(multipleHundredths).toBeGreaterThan(0);
			expect(multipleHundredths).toBeLessThanOrEqual(MAX_OVERTIME_MULTIPLE_HUNDREDTHS);
		}
	);

	it('should keep the second stage of overtime by hours exact', () => {
		// The rates' hours × multiples × 12, times the remainder of the pay over the year's
		// hours, which is less than the largest year's hours
		const largestPaidHoursPerYearTenThousandths =
			DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS.length *
			MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS *
			MAX_OVERTIME_MULTIPLE_HUNDREDTHS *
			MONTHS_PER_YEAR;
		expect(
			largestPaidHoursPerYearTenThousandths * MAX_HOURS_PER_WEEK_HUNDREDTHS * WEEKS_PER_YEAR
		).toBeLessThan(Number.MAX_SAFE_INTEGER);
	});
});

describe('PAY_CYCLE_DAYS', () => {
	it.for<{ payFrequency: Exclude<PayFrequency, 'monthly'> }>([
		{ payFrequency: 'weekly' },
		{ payFrequency: 'two-weekly' },
		{ payFrequency: 'four-weekly' }
	])('should make a year of $payFrequency paydays last 52 weeks', ({ payFrequency }) => {
		expect(PAY_CYCLE_DAYS[payFrequency] * PAYDAYS_PER_YEAR[payFrequency]).toBe(DAYS_IN_52_WEEKS);
	});
});

describe('TAX_CODE_RANGE_TOP_PENCE', () => {
	it('should make a code number stand for the last whole pound of its range', () => {
		expect(TAX_CODE_RANGE_TOP_PENCE).toBe(TAX_CODE_UNIT_PENCE - PENCE_PER_POUND);
	});
});

describe('free pay blocks', () => {
	// Paragraph 4.3.1c of HMRC's Specification for PAYE Tax Table Routines v24.0: a block
	// of 500 code units is £5,000 a year, held as £96.16 a week and £416.67 a month
	it.for<{ table: string; blockPence: number; tablePeriods: number }>([
		{ table: 'week', blockPence: WEEKLY_FREE_PAY_BLOCK_PENCE, tablePeriods: TAX_TABLE_WEEKS },
		{ table: 'month', blockPence: MONTHLY_FREE_PAY_BLOCK_PENCE, tablePeriods: TAX_TABLE_MONTHS }
	])(
		'should give a block of 500 code units for one table $table, rounded up to the penny',
		({ blockPence, tablePeriods }) => {
			expect(blockPence).toBe(
				Math.ceil((TAX_CODE_BLOCK_SIZE * TAX_CODE_UNIT_PENCE) / tablePeriods)
			);
		}
	);
});

describe('NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH', () => {
	// Section 4.2 of HMRC's NI guidance for software developers: 5 tenths of a penny or less
	// rounds down, and 6 or more up
	it('should round half a penny down and a tenth more up', () => {
		expect(NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH).toBe(TENTHS_PER_PENNY / 2 + 1);
	});
});

describe('required salary search', () => {
	// The smallest gain is a product of two rates in basis points, so it is held in units of
	// 0.00000001
	it('should hold the smallest gain in hundred-millionths', () => {
		expect(GAIN_UNITS_PER_WHOLE).toBe(100_000_000);
	});

	// Payroll cuts each loan's repayment on a payday down to whole pounds (section 3 of HMRC's
	// "Collection of student loans from 6 April 2026")
	it('should allow a whole pound for each loan on each payday', () => {
		expect(LOAN_ROUNDING_FALL_PENCE).toBeGreaterThanOrEqual(PENCE_PER_POUND);
	});

	// Tax cuts taxable pay to date to whole pounds and takes no more than half of a pound, and NI
	// rounds to the penny on top
	it('should allow the tax on a whole pound and the NI rounding on each payday', () => {
		expect(PAYDAY_ROUNDING_FALL_PENCE).toBeGreaterThan(
			(PENCE_PER_POUND * OVERRIDING_LIMIT_BP) / FULL_RATE_BP
		);
	});

	// The largest step of a built code is its last, from 1T to 0T. Code 1 stands for £19 of
	// allowance (paragraph 4.3.1b of HMRC's Specification for PAYE Tax Table Routines v24.0),
	// which weekly free pay, rounded up to the penny, makes £0.37 × 52 = £19.24 a year. Tax
	// takes no more than half of it
	it('should allow the tax on the largest step of a built code', () => {
		const largestStepPence =
			Math.ceil((TAX_CODE_UNIT_PENCE + TAX_CODE_RANGE_TOP_PENCE) / TAX_TABLE_WEEKS) *
			TAX_TABLE_WEEKS;
		expect((largestStepPence * OVERRIDING_LIMIT_BP) / FULL_RATE_BP).toBeLessThanOrEqual(
			CODE_STEP_FALL_PENCE
		);
	});

	// With no pension the widest scan is weekly with Plan 2 and the postgraduate loan. The
	// largest fall is 52 × (£1 + 2 × £1) + £10 = £166, and in the taper each £1 of salary adds
	// at least 100% − 60% − 2% − 9% − 6% = 23%, so the scan is £166 ÷ 0.23 = £721.74, up to
	// £722. The limit turns away only a pension percentage
	it('should let every scan with no pension through', () => {
		expect(MAX_REQUIRED_SALARY_SCAN_POUNDS).toBeGreaterThanOrEqual(722);
	});
});
