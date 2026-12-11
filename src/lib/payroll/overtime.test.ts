import type { PayFrequency } from '#lib/tax-years.ts';
import type {
	Overtime,
	OvertimeEntries,
	OvertimeField,
	SalaryOvertimeEntries
} from './overtime.ts';
import { describe, expect, it } from 'vitest';
import {
	AMOUNT_FORMAT_MESSAGE,
	AMOUNT_MISSING_MESSAGE,
	HOURS_PER_WEEK_MESSAGE,
	OVERTIME_HOURS_MESSAGE,
	OVERTIME_MULTIPLE_MESSAGE
} from '#lib/errors.ts';
import { LONG_DIGITS_TEXT, LONG_INPUT_TIMEOUT_MS, LONG_LETTERS_TEXT } from '#lib/testing.ts';
import {
	hourlyRateFromTypedRate,
	overtimeOnSalary,
	overtimePerPaydayPence,
	readHoursPerWeek,
	readOvertime,
	readRateHours,
	readRateMultiple,
	readSalaryHoursPerWeek,
	readSalaryOvertime
} from './overtime.ts';

// £36,000 for 37.5 hours a week, so 37.5 × 52 = 1,950 hours a year
const SALARY_RATE = { payPence: 3_600_000, hoursHundredths: 195_000 };
// 10 hours a month at 1.5 and 4 hours at 2, which is 23 hours' pay a month
const OVERTIME_LINES = [
	{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 },
	{ hoursPerMonthHundredths: 400, multipleHundredths: 200 }
];

// The digits pass the pattern and read as Infinity, which each reader's upper limit turns away
const LONG_TEXTS: readonly { label: string; text: string }[] = [
	{ label: 'a run of 100,000 digits', text: LONG_DIGITS_TEXT },
	{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT }
];

// Overtime by hours of 10 hours a month at 1.5 on the first rate, ticked as pensionable on a
// percentage of gross pay, with a set amount of £100 a month typed and hidden. Each test changes
// what it tests
const HOURS_ENTRIES: OvertimeEntries = {
	method: 'hours',
	rates: [rateTexts('10'), rateTexts('')],
	amountText: '100',
	amountPeriod: 'monthly',
	isPensionableTicked: true,
	isOnGrossPay: true
};

/** Gives a rate's fields, with the multiple the form starts the first rate on. */
function rateTexts(hoursText: string, multipleText = '1.5') {
	return { hoursText, multipleText };
}

describe('overtimeOnSalary', () => {
	it('should pay overtime by hours at the hourly rate of the salary', () => {
		// £36,000 for 40 hours a week, so 40 × 52 = 2,080 hours a year. Hours other than the
		// default 37.5 show that the rate uses the hours in the choice
		expect(
			overtimeOnSalary(
				{ kind: 'hours', lines: OVERTIME_LINES, hoursPerWeekHundredths: 4000, isPensionable: true },
				3_600_000
			)
		).toEqual({
			kind: 'hours',
			lines: OVERTIME_LINES,
			hourlyRate: { payPence: 3_600_000, hoursHundredths: 208_000 },
			isPensionable: true
		});
	});

	it('should keep a set amount as given', () => {
		const lumpSum: Overtime = {
			kind: 'lump-sum',
			amountPence: 10_000,
			amountPeriod: 'weekly',
			isPensionable: false
		};
		expect(overtimeOnSalary(lumpSum, 3_600_000)).toEqual(lumpSum);
	});

	it('should give no overtime for none', () => {
		expect(overtimeOnSalary(undefined, 3_600_000)).toBeUndefined();
	});
});

describe('hourlyRateFromTypedRate', () => {
	it('should keep the typed rate as the pay for one hour', () => {
		// £18.00 typed for one hour, which is 100 hundredths
		expect(hourlyRateFromTypedRate(1800)).toEqual({ payPence: 1800, hoursHundredths: 100 });
	});
});

describe('overtimePerPaydayPence', () => {
	// Worked by hand: 23 × £36,000 ÷ 1,950 = £424.6153… a month, and × 12 ÷ 13 = £391.9526…
	// four-weekly, the only row by hours that rounds down
	it.for<{ payFrequency: PayFrequency; pence: number }>([
		{ payFrequency: 'monthly', pence: 42_462 },
		{ payFrequency: 'four-weekly', pence: 39_195 }
	])(
		'should pay 23 hours a month, $pence pence, on $payFrequency pay',
		({ payFrequency, pence }) => {
			const overtime: Overtime = {
				kind: 'hours',
				lines: OVERTIME_LINES,
				hourlyRate: SALARY_RATE,
				isPensionable: false
			};
			expect(overtimePerPaydayPence(overtime, payFrequency)).toBe(pence);
		}
	);

	it.for<{
		row: string;
		hourlyRate: typeof SALARY_RATE;
		line: (typeof OVERTIME_LINES)[number];
		payFrequency: PayFrequency;
		pence: number;
	}>([
		// £19,500 for 37.5 hours a week is £10.00 an hour; 1.15 × 1.25 × £10.00 = £14.375, an
		// exact half penny, so up
		{
			row: 'an exact half penny',
			hourlyRate: { payPence: 1_950_000, hoursHundredths: 195_000 },
			line: { hoursPerMonthHundredths: 115, multipleHundredths: 125 },
			payFrequency: 'monthly',
			pence: 1438
		},
		// £18.00 typed for one hour; 10 × 1.5 × £18.00 = £270.00 a month, and £270 × 12 ÷ 52 =
		// £62.3076… a week
		{
			row: 'a typed rate on weekly pay',
			hourlyRate: { payPence: 1800, hoursHundredths: 100 },
			line: { hoursPerMonthHundredths: 1000, multipleHundredths: 150 },
			payFrequency: 'weekly',
			pence: 6231
		},
		// Worked by hand: 534.07 hours at 8.21 times on £1,404,474.50 for 166.21 hours a week, paid
		// four-weekly. A = 53,407 × 821 × 12 = 526,165,764; the hours are 16,621 × 52 = 864,292;
		// 526,165,764 × 140,447,450 = 73,898,639,831,101,800, over 100 × 864,292 × 13 =
		// 1,123,579,600, is 65,770,720 remainder 561,789,800, exactly half, so up to 65,770,721.
		// Worked in floating point as one expression it comes to 65,770,720
		{
			row: 'an exact half past 2^53',
			hourlyRate: { payPence: 140_447_450, hoursHundredths: 864_292 },
			line: { hoursPerMonthHundredths: 53_407, multipleHundredths: 821 },
			payFrequency: 'four-weekly',
			pence: 65_770_721
		}
	])('should pay $pence pence for $row', ({ hourlyRate, line, payFrequency, pence }) => {
		const overtime: Overtime = { kind: 'hours', lines: [line], hourlyRate, isPensionable: false };
		expect(overtimePerPaydayPence(overtime, payFrequency)).toBe(pence);
	});

	it('should work the largest inputs the fields take exactly', () => {
		// Worked by hand: two rates of 744 hours at 10 times on £10,000,000 for 0.01 hours a week,
		// paid monthly. A = 2 × 74,400 × 1,000 × 12 = 1,785,600,000; the hours are 1 × 52 = 52;
		// 1,785,600,000 × 1,000,000,000 = 1,785,600,000,000,000,000, over 100 × 52 × 12 = 62,400,
		// is 28,615,384,615,384 remainder 38,400, more than half, so up. The payroll refuses it
		const overtime: Overtime = {
			kind: 'hours',
			lines: [
				{ hoursPerMonthHundredths: 74_400, multipleHundredths: 1000 },
				{ hoursPerMonthHundredths: 74_400, multipleHundredths: 1000 }
			],
			hourlyRate: { payPence: 1_000_000_000, hoursHundredths: 52 },
			isPensionable: false
		};
		expect(overtimePerPaydayPence(overtime, 'monthly')).toBe(28_615_384_615_385);
	});

	it('should pay nothing for rates with no hours', () => {
		const overtime: Overtime = {
			kind: 'hours',
			lines: [{ hoursPerMonthHundredths: 0, multipleHundredths: 150 }],
			hourlyRate: SALARY_RATE,
			isPensionable: false
		};
		expect(overtimePerPaydayPence(overtime, 'monthly')).toBe(0);
	});

	// Worked by hand: the amount × its periods in a year ÷ the paydays in a year, to the nearest
	// penny
	it.for<{ row: string; overtime: Overtime; payFrequency: PayFrequency; pence: number }>([
		{
			row: '£100 a week on monthly pay',
			overtime: {
				kind: 'lump-sum',
				amountPence: 10_000,
				amountPeriod: 'weekly',
				isPensionable: false
			},
			payFrequency: 'monthly',
			pence: 43_333
		},
		{
			row: '£200 a month on weekly pay',
			overtime: {
				kind: 'lump-sum',
				amountPence: 20_000,
				amountPeriod: 'monthly',
				isPensionable: false
			},
			payFrequency: 'weekly',
			pence: 4615
		}
	])('should pay $pence pence for $row', ({ overtime, payFrequency, pence }) => {
		expect(overtimePerPaydayPence(overtime, payFrequency)).toBe(pence);
	});
});

describe('readRateHours', () => {
	// 0 to 744 with up to two decimal places, and a rate with no hours adds nothing
	it.for([
		{ text: '', hundredths: 0 },
		{ text: '  ', hundredths: 0 },
		{ text: '0', hundredths: 0 },
		{ text: '0.01', hundredths: 1 },
		{ text: '7.5', hundredths: 750 },
		{ text: ' 10 ', hundredths: 1000 },
		{ text: '744', hundredths: 74_400 }
	])('should read "$text" as $hundredths hundredths', ({ text, hundredths }) => {
		expect(readRateHours([rateTexts('5'), rateTexts(text)], 1)).toEqual({
			success: true,
			data: hundredths
		});
	});

	it.for([{ text: '744.01' }, { text: '7.555' }, { text: '-1' }, { text: 'ten' }])(
		'should refuse "$text"',
		({ text }) => {
			expect(readRateHours([rateTexts('5'), rateTexts(text)], 1)).toEqual({
				success: false,
				error: OVERTIME_HOURS_MESSAGE
			});
		}
	);

	it.for(LONG_TEXTS)(
		'should refuse $label quickly',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text }) => {
			expect(readRateHours([rateTexts('5'), rateTexts(text)], 1)).toEqual({
				success: false,
				error: OVERTIME_HOURS_MESSAGE
			});
		}
	);

	// Overtime by hours needs some hours, and the first rate carries the message while every
	// rate is blank. A 0 is typed, so it is not blank
	it.for([
		{
			label: 'every rate blank',
			first: '',
			second: ' ',
			expected: { success: false, error: OVERTIME_HOURS_MESSAGE }
		},
		{
			label: 'only the second rate typed',
			first: '',
			second: '4',
			expected: { success: true, data: 0 }
		},
		{ label: 'a first rate of 0', first: '0', second: '', expected: { success: true, data: 0 } },
		{
			label: 'a first rate typed',
			first: '7.5',
			second: '',
			expected: { success: true, data: 750 }
		}
	])('should read the first rate with $label', ({ first, second, expected }) => {
		expect(readRateHours([rateTexts(first), rateTexts(second)], 0)).toEqual(expected);
	});

	it('should read a blank second rate as 0 while every rate is blank', () => {
		expect(readRateHours([rateTexts(''), rateTexts('')], 1)).toEqual({ success: true, data: 0 });
	});
});

describe('readRateMultiple', () => {
	// More than 0 and up to 10 with up to two decimal places, while the rate has hours
	it.for([
		{ text: '0.01', hundredths: 1 },
		{ text: '1.5', hundredths: 150 },
		{ text: '10', hundredths: 1000 }
	])('should read "$text" as $hundredths hundredths', ({ text, hundredths }) => {
		expect(readRateMultiple({ hoursText: '10', multipleText: text })).toEqual({
			success: true,
			data: hundredths
		});
	});

	it.for([{ text: '' }, { text: '0' }, { text: '10.01' }, { text: '1.555' }, { text: 'double' }])(
		'should refuse "$text"',
		({ text }) => {
			expect(readRateMultiple({ hoursText: '10', multipleText: text })).toEqual({
				success: false,
				error: OVERTIME_MULTIPLE_MESSAGE
			});
		}
	);

	it.for(LONG_TEXTS)(
		'should refuse $label quickly',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text }) => {
			expect(readRateMultiple({ hoursText: '10', multipleText: text })).toEqual({
				success: false,
				error: OVERTIME_MULTIPLE_MESSAGE
			});
		}
	);

	// A rate with no hours adds nothing, so its multiple is not needed
	it.for([{ hoursText: '' }, { hoursText: '  ' }, { hoursText: '0' }, { hoursText: '0.00' }])(
		'should not need the multiple with hours of "$hoursText"',
		({ hoursText }) => {
			expect(readRateMultiple({ hoursText, multipleText: 'double' })).toEqual({
				success: true,
				data: undefined
			});
		}
	);

	// Hours that cannot be read have a message of their own, and the multiple is checked too
	it('should need the multiple while the hours cannot be read', () => {
		expect(readRateMultiple({ hoursText: 'ten', multipleText: '' })).toEqual({
			success: false,
			error: OVERTIME_MULTIPLE_MESSAGE
		});
	});
});

describe('readSalaryHoursPerWeek', () => {
	it.for([
		{ label: 'every rate blank', first: '', second: '' },
		{ label: 'hours of 0', first: '0', second: '' }
	])('should not need the hours a week with $label', ({ first, second }) => {
		expect(readSalaryHoursPerWeek([rateTexts(first), rateTexts(second)], 'ten')).toEqual({
			success: true,
			data: undefined
		});
	});

	it.for([
		{ label: 'the first rate has hours', first: '10', second: '' },
		{ label: 'the second rate has hours', first: '', second: '4' },
		{ label: 'hours cannot be read', first: 'ten', second: '' }
	])('should need the hours a week when $label', ({ first, second }) => {
		const rates = [rateTexts(first), rateTexts(second)];
		expect(readSalaryHoursPerWeek(rates, '40')).toEqual({ success: true, data: 4000 });
		expect(readSalaryHoursPerWeek(rates, '')).toEqual({
			success: false,
			error: HOURS_PER_WEEK_MESSAGE
		});
	});

	it.for(LONG_TEXTS)(
		'should refuse $label quickly',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text }) => {
			expect(readSalaryHoursPerWeek([rateTexts('10'), rateTexts('')], text)).toEqual({
				success: false,
				error: HOURS_PER_WEEK_MESSAGE
			});
		}
	);
});

describe('readOvertime', () => {
	it('should give no overtime for none, whatever is typed', () => {
		expect(
			readOvertime({
				...HOURS_ENTRIES,
				method: 'none',
				rates: [rateTexts('ten'), rateTexts('')],
				amountText: 'ten'
			})
		).toEqual({ success: true, data: undefined });
	});

	// The rates are left out of a set amount, whatever they hold
	it.for([
		{ text: '250', amountPence: 25_000 },
		{ text: '£1,250.50', amountPence: 125_050 }
	])('should read a set amount of "$text"', ({ text, amountPence }) => {
		expect(
			readOvertime({
				...HOURS_ENTRIES,
				method: 'lump-sum',
				rates: [rateTexts('ten'), rateTexts('')],
				amountText: text,
				amountPeriod: 'weekly'
			})
		).toEqual({
			success: true,
			data: { kind: 'lump-sum', amountPence, amountPeriod: 'weekly', isPensionable: true }
		});
	});

	it('should give no overtime for a set amount of £0', () => {
		expect(readOvertime({ ...HOURS_ENTRIES, method: 'lump-sum', amountText: '0' })).toEqual({
			success: true,
			data: undefined
		});
	});

	// Once a set amount is picked it is needed, so a blank one gets its message
	it.for([
		{ text: '', error: AMOUNT_MISSING_MESSAGE },
		{ text: 'ten', error: AMOUNT_FORMAT_MESSAGE }
	])('should refuse a set amount of "$text"', ({ text, error }) => {
		expect(readOvertime({ ...HOURS_ENTRIES, method: 'lump-sum', amountText: text })).toEqual({
			success: false,
			error,
			field: { name: 'amount' }
		});
	});

	// A rate with no hours is left out, whatever its multiple holds
	it.for([
		{
			label: 'both rates',
			rates: [rateTexts('10', '1.5'), rateTexts('4', '2')],
			lines: [
				{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 },
				{ hoursPerMonthHundredths: 400, multipleHundredths: 200 }
			]
		},
		{
			label: 'the first rate',
			rates: [rateTexts('10', '1.5'), rateTexts('', 'double')],
			lines: [{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 }]
		},
		{
			label: 'the second rate',
			rates: [rateTexts('0', ''), rateTexts('4', '2')],
			lines: [{ hoursPerMonthHundredths: 400, multipleHundredths: 200 }]
		}
	])('should read overtime by hours on $label', ({ rates, lines }) => {
		expect(readOvertime({ ...HOURS_ENTRIES, rates })).toEqual({
			success: true,
			data: { kind: 'hours', lines, isPensionable: true }
		});
	});

	it('should give no overtime for hours of 0 on every rate', () => {
		expect(readOvertime({ ...HOURS_ENTRIES, rates: [rateTexts('0'), rateTexts('')] })).toEqual({
			success: true,
			data: undefined
		});
	});

	// The fields in page order are the first rate's hours and multiple, then the second rate's
	it.for<{
		label: string;
		rates: ReturnType<typeof rateTexts>[];
		error: string;
		field: OvertimeField;
	}>([
		{
			label: 'every rate blank',
			rates: [rateTexts(''), rateTexts('')],
			error: OVERTIME_HOURS_MESSAGE,
			field: { name: 'hours', rate: 0 }
		},
		{
			label: 'the first hours wrong before their multiple',
			rates: [rateTexts('ten', ''), rateTexts('4')],
			error: OVERTIME_HOURS_MESSAGE,
			field: { name: 'hours', rate: 0 }
		},
		{
			label: 'the first multiple wrong before the second hours',
			rates: [rateTexts('10', ''), rateTexts('ten')],
			error: OVERTIME_MULTIPLE_MESSAGE,
			field: { name: 'multiple', rate: 0 }
		},
		{
			label: 'the second hours wrong',
			rates: [rateTexts('10'), rateTexts('ten', '')],
			error: OVERTIME_HOURS_MESSAGE,
			field: { name: 'hours', rate: 1 }
		},
		{
			label: 'the second multiple wrong',
			rates: [rateTexts('10'), rateTexts('4', '0')],
			error: OVERTIME_MULTIPLE_MESSAGE,
			field: { name: 'multiple', rate: 1 }
		}
	])('should name the first wrong field with $label', ({ rates, error, field }) => {
		expect(readOvertime({ ...HOURS_ENTRIES, rates })).toEqual({ success: false, error, field });
	});

	// The tick counts only on a percentage of gross pay, the one base that leaves overtime out
	it.for([
		{
			label: 'ticked on gross pay',
			isPensionableTicked: true,
			isOnGrossPay: true,
			isPensionable: true
		},
		{
			label: 'ticked on another base',
			isPensionableTicked: true,
			isOnGrossPay: false,
			isPensionable: false
		},
		{
			label: 'not ticked on gross pay',
			isPensionableTicked: false,
			isOnGrossPay: true,
			isPensionable: false
		}
	])(
		'should make overtime pensionable $isPensionable when $label',
		({ isPensionableTicked, isOnGrossPay, isPensionable }) => {
			const entries = { ...HOURS_ENTRIES, isPensionableTicked, isOnGrossPay };
			expect(readOvertime(entries)).toEqual({
				success: true,
				data: {
					kind: 'hours',
					lines: [{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 }],
					isPensionable
				}
			});
			expect(readOvertime({ ...entries, method: 'lump-sum', amountText: '250' })).toEqual({
				success: true,
				data: { kind: 'lump-sum', amountPence: 25_000, amountPeriod: 'monthly', isPensionable }
			});
		}
	);

	// Pay by the hour has no hours a week, so whatever they hold is left out
	it('should leave the hours a week out', () => {
		const entries: SalaryOvertimeEntries = { ...HOURS_ENTRIES, hoursPerWeekText: 'ten' };
		expect(readOvertime(entries)).toStrictEqual({
			success: true,
			data: {
				kind: 'hours',
				lines: [{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 }],
				isPensionable: true
			}
		});
	});
});

describe('readSalaryOvertime', () => {
	it('should carry the hours a week with overtime by hours', () => {
		expect(readSalaryOvertime({ ...HOURS_ENTRIES, hoursPerWeekText: '40' })).toEqual({
			success: true,
			data: {
				kind: 'hours',
				lines: [{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 }],
				hoursPerWeekHundredths: 4000,
				isPensionable: true
			}
		});
	});

	it.for([{ text: '' }, { text: '0' }, { text: 'forty' }])(
		'should name the hours a week of "$text"',
		({ text }) => {
			expect(readSalaryOvertime({ ...HOURS_ENTRIES, hoursPerWeekText: text })).toEqual({
				success: false,
				error: HOURS_PER_WEEK_MESSAGE,
				field: { name: 'hours-per-week' }
			});
		}
	);

	// The hours a week come after the rates on the page
	it('should name a wrong rate before wrong hours a week', () => {
		expect(
			readSalaryOvertime({
				...HOURS_ENTRIES,
				rates: [rateTexts('10'), rateTexts('ten')],
				hoursPerWeekText: ''
			})
		).toEqual({ success: false, error: OVERTIME_HOURS_MESSAGE, field: { name: 'hours', rate: 1 } });
	});

	// With no rate in use, or no overtime by hours, the hours a week are not needed
	it.for<{ label: string; entries: Partial<SalaryOvertimeEntries> }>([
		{ label: 'hours of 0', entries: { rates: [rateTexts('0'), rateTexts('')] } },
		{ label: 'none', entries: { method: 'none' } },
		{ label: 'a set amount of £0', entries: { method: 'lump-sum', amountText: '0' } }
	])('should give no overtime for $label whatever the hours a week hold', ({ entries }) => {
		expect(readSalaryOvertime({ ...HOURS_ENTRIES, ...entries, hoursPerWeekText: 'forty' })).toEqual(
			{ success: true, data: undefined }
		);
	});

	it('should keep a set amount as read, whatever the hours a week hold', () => {
		expect(
			readSalaryOvertime({
				...HOURS_ENTRIES,
				method: 'lump-sum',
				amountText: '250',
				hoursPerWeekText: 'forty'
			})
		).toEqual({
			success: true,
			data: { kind: 'lump-sum', amountPence: 25_000, amountPeriod: 'monthly', isPensionable: true }
		});
	});
});

describe('readHoursPerWeek', () => {
	// More than 0 and up to 168 with up to two decimal places
	it.for([
		{ text: '0.01', hundredths: 1 },
		{ text: '37.5', hundredths: 3750 },
		{ text: '168', hundredths: 16_800 }
	])('should read "$text" as $hundredths hundredths', ({ text, hundredths }) => {
		expect(readHoursPerWeek(text)).toEqual({ success: true, data: hundredths });
	});

	it.for([{ text: '' }, { text: '0' }, { text: '168.01' }, { text: '37.555' }, { text: '-1' }])(
		'should refuse "$text"',
		({ text }) => {
			expect(readHoursPerWeek(text)).toEqual({ success: false, error: HOURS_PER_WEEK_MESSAGE });
		}
	);

	it.for(LONG_TEXTS)(
		'should refuse $label quickly',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text }) => {
			expect(readHoursPerWeek(text)).toEqual({ success: false, error: HOURS_PER_WEEK_MESSAGE });
		}
	);
});
