import type { PeriodAmount } from './money.ts';
import type { PayFrequency } from './tax-years.ts';
import { describe, expect, it } from 'vitest';
import {
	AMOUNT_FORMAT_MESSAGE,
	AMOUNT_MISSING_MESSAGE,
	AMOUNT_ZERO_MESSAGE,
	amountTooLargeMessage
} from './errors.ts';
import {
	amountPerPaydayPence,
	averagePerPeriodPence,
	formatChangePence,
	formatHundredths,
	formatPence,
	formatRateBp,
	formatShareBp,
	formatWholePounds,
	parseHundredths,
	parsePositivePounds,
	parsePounds,
	splitYearlyPayPence
} from './money.ts';
import { LONG_DIGITS_TEXT, LONG_INPUT_TIMEOUT_MS, LONG_LETTERS_TEXT } from './testing.ts';

describe('formatPence', () => {
	it.for([
		{ pence: 0, expected: '£0.00' },
		{ pence: 5, expected: '£0.05' },
		{ pence: 123_450, expected: '£1,234.50' },
		{ pence: 1_000_000_000, expected: '£10,000,000.00' }
	])('should show $pence pence as $expected', ({ pence, expected }) => {
		expect(formatPence(pence)).toBe(expected);
	});
});

describe('formatWholePounds', () => {
	// £30,042 is a salary the required salary search finds, and £10,000,000 the limit its
	// no-answer message names
	it.for([
		{ pence: 0, expected: '£0' },
		{ pence: 3_004_200, expected: '£30,042' },
		{ pence: 1_000_000_000, expected: '£10,000,000' }
	])('should show $pence pence as $expected', ({ pence, expected }) => {
		expect(formatWholePounds(pence)).toBe(expected);
	});
});

describe('formatChangePence', () => {
	// Changes in take-home pay at £35,000 paid monthly: £180.00 more on Plan 2 from 2024 to 2025
	// to 2026 to 2027, and £900.00 less once Plan 5 starts in 2026 to 2027. £0.00 is a line that
	// is the same in both years
	it.for([
		{ pence: 18_000, expected: '+£180.00' },
		{ pence: -90_000, expected: '-£900.00' },
		{ pence: 0, expected: '£0.00' },
		{ pence: 1, expected: '+£0.01' },
		{ pence: -1, expected: '-£0.01' }
	])('should show $pence pence as $expected', ({ pence, expected }) => {
		expect(formatChangePence(pence)).toBe(expected);
	});
});

describe('formatRateBp', () => {
	it.for([
		{ rateBp: 2000, expected: '20%' },
		// The employer NI rate in 2024 to 2025
		{ rateBp: 1380, expected: '13.8%' },
		// The reduced employee NI rate from 2024 to 2025
		{ rateBp: 185, expected: '1.85%' }
	])('should show $rateBp basis points as $expected', ({ rateBp, expected }) => {
		expect(formatRateBp(rateBp)).toBe(expected);
	});
});

describe('formatShareBp', () => {
	it.for([
		{ shareBp: 7340, expected: '73.4%' },
		// A whole percentage keeps its decimal place, and so does none
		{ shareBp: 8000, expected: '80.0%' },
		{ shareBp: 0, expected: '0.0%' }
	])('should show $shareBp basis points as $expected', ({ shareBp, expected }) => {
		expect(formatShareBp(shareBp)).toBe(expected);
	});
});

describe('formatHundredths', () => {
	it.for([
		{ hundredths: 3750, expected: '37.5' },
		{ hundredths: 150, expected: '1.5' },
		{ hundredths: 200, expected: '2' },
		{ hundredths: 1, expected: '0.01' },
		{ hundredths: 0, expected: '0' },
		// No comma, so that the text reads back as the same number
		{ hundredths: 123_456, expected: '1234.56' }
	])('should show $hundredths hundredths as $expected', ({ hundredths, expected }) => {
		expect(formatHundredths(hundredths)).toBe(expected);
	});
});

describe('parsePounds', () => {
	it.for([
		{ text: '32000', pence: 3_200_000 },
		{ text: '£32,000', pence: 3_200_000 },
		{ text: '2,500.50', pence: 250_050 },
		{ text: '100,000', pence: 10_000_000 },
		{ text: '5.5', pence: 550 },
		{ text: '0', pence: 0 },
		{ text: '  £32,000  ', pence: 3_200_000 },
		// 0.29 × 100 is 28.999999999999996 in floating point
		{ text: '0.29', pence: 29 },
		// 1.1 × 100 is 110.00000000000001 in floating point
		{ text: '1.10', pence: 110 },
		{ text: '£10,000,000.00', pence: 1_000_000_000 }
	])('should read "$text" as $pence pence', ({ text, pence }) => {
		expect(parsePounds(text)).toEqual({ success: true, data: pence });
	});

	it.for([
		{ label: 'empty text', text: '' },
		{ label: 'spaces only', text: ' '.repeat(3) }
	])('should ask for an amount, never give £0, for $label', ({ text }) => {
		expect(parsePounds(text)).toEqual({ success: false, error: AMOUNT_MISSING_MESSAGE });
	});

	// Number alone would accept 1e3 and 0x10
	it.for([
		{ text: '1e3' },
		{ text: '0x10' },
		{ text: '1,2,3' },
		// A decimal comma, which must not be read as £3,200
		{ text: '32,00' },
		// A group of four, which must not be read as £320,000
		{ text: '32,0000' },
		// A first group of four, which must not be read as £1,234,567
		{ text: '1234,567' },
		{ text: '30 000' },
		{ text: '-5' },
		{ text: '2,500.505' },
		{ text: '.5' },
		{ text: '£' }
	])('should show how to write an amount for "$text"', ({ text }) => {
		expect(parsePounds(text)).toEqual({ success: false, error: AMOUNT_FORMAT_MESSAGE });
	});

	it('should refuse a penny over £10,000,000.00', () => {
		expect(parsePounds('10,000,000.01')).toEqual({
			success: false,
			error: amountTooLargeMessage('£10,000,000.00')
		});
	});

	it.for([
		{
			label: 'a run of 100,000 digits',
			text: LONG_DIGITS_TEXT,
			error: amountTooLargeMessage('£10,000,000.00')
		},
		{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT, error: AMOUNT_FORMAT_MESSAGE }
	])('should refuse $label quickly', { timeout: LONG_INPUT_TIMEOUT_MS }, ({ text, error }) => {
		expect(parsePounds(text)).toEqual({ success: false, error });
	});
});

describe('parsePositivePounds', () => {
	it.for([
		{ text: '0.01', pence: 1 },
		{ text: '£2,500', pence: 250_000 }
	])('should read "$text" as $pence pence', ({ text, pence }) => {
		expect(parsePositivePounds(text)).toEqual({ success: true, data: pence });
	});

	it.for([{ text: '0' }, { text: '£0.00' }])(
		'should ask for more than £0 for "$text"',
		({ text }) => {
			expect(parsePositivePounds(text)).toEqual({ success: false, error: AMOUNT_ZERO_MESSAGE });
		}
	);

	it('should keep the message for blank text', () => {
		expect(parsePositivePounds('')).toEqual({ success: false, error: AMOUNT_MISSING_MESSAGE });
	});

	it.for([
		{
			label: 'a run of 100,000 digits',
			text: LONG_DIGITS_TEXT,
			error: amountTooLargeMessage('£10,000,000.00')
		},
		{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT, error: AMOUNT_FORMAT_MESSAGE }
	])('should refuse $label quickly', { timeout: LONG_INPUT_TIMEOUT_MS }, ({ text, error }) => {
		expect(parsePositivePounds(text)).toEqual({ success: false, error });
	});
});

describe('parseHundredths', () => {
	it.for([
		{ text: '5', hundredths: 500 },
		{ text: '5.25', hundredths: 525 },
		{ text: '37.5', hundredths: 3750 },
		{ text: '0.01', hundredths: 1 },
		{ text: '100', hundredths: 10_000 },
		{ text: ' 7 ', hundredths: 700 },
		// 0.29 × 100 is 28.999999999999996 in floating point
		{ text: '0.29', hundredths: 29 }
	])('should read "$text" as $hundredths hundredths', ({ text, hundredths }) => {
		expect(parseHundredths(text)).toBe(hundredths);
	});

	it.for([
		{ text: '' },
		{ text: '5.255' },
		{ text: '.5' },
		{ text: '1e2' },
		{ text: '-1' },
		{ text: '5%' },
		{ text: '5,25' }
	])('should refuse "$text"', ({ text }) => {
		expect(parseHundredths(text)).toBeUndefined();
	});

	// The digits pass the pattern and read as Infinity, so each caller's upper limit turns them
	// away
	it.for([
		{ label: 'a run of 100,000 digits', text: LONG_DIGITS_TEXT, hundredths: Infinity },
		{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT, hundredths: undefined }
	])(
		'should give $hundredths for $label quickly',
		{ timeout: LONG_INPUT_TIMEOUT_MS },
		({ text, hundredths }) => {
			expect(parseHundredths(text)).toBe(hundredths);
		}
	);
});

describe('amountPerPaydayPence', () => {
	// Worked by hand: the amount × its periods in a year ÷ the paydays in a year, to the
	// nearest penny. £100 × 52 ÷ 12 = £433.333; £50 × 12 ÷ 52 = £11.538; £200 × 13 ÷ 12 =
	// £216.667; £1,000 ÷ 13 = £76.923; £200 × 12 ÷ 52 = £46.1538 and £200 × 12 ÷ 13 =
	// £184.6153; and 10,002p ÷ 12 = 833.5p, an exact half penny, so up to 834p
	it.for<{ amount: PeriodAmount; payFrequency: PayFrequency; pence: number }>([
		{
			amount: { amountPence: 10_000, amountPeriod: 'weekly' },
			payFrequency: 'monthly',
			pence: 43_333
		},
		{
			amount: { amountPence: 120_000, amountPeriod: 'yearly' },
			payFrequency: 'monthly',
			pence: 10_000
		},
		{
			amount: { amountPence: 5000, amountPeriod: 'monthly' },
			payFrequency: 'weekly',
			pence: 1154
		},
		{
			amount: { amountPence: 20_000, amountPeriod: 'four-weekly' },
			payFrequency: 'monthly',
			pence: 21_667
		},
		{
			amount: { amountPence: 10_000, amountPeriod: 'weekly' },
			payFrequency: 'two-weekly',
			pence: 20_000
		},
		{
			amount: { amountPence: 100_000, amountPeriod: 'yearly' },
			payFrequency: 'four-weekly',
			pence: 7692
		},
		{
			amount: { amountPence: 25_000, amountPeriod: 'monthly' },
			payFrequency: 'monthly',
			pence: 25_000
		},
		{
			amount: { amountPence: 20_000, amountPeriod: 'monthly' },
			payFrequency: 'weekly',
			pence: 4615
		},
		{
			amount: { amountPence: 20_000, amountPeriod: 'monthly' },
			payFrequency: 'four-weekly',
			pence: 18_462
		},
		{
			amount: { amountPence: 10_002, amountPeriod: 'yearly' },
			payFrequency: 'monthly',
			pence: 834
		}
	])(
		'should take $pence pence on each $payFrequency payday for $amount.amountPence pence $amount.amountPeriod',
		({ amount, payFrequency, pence }) => {
			expect(amountPerPaydayPence(amount, payFrequency)).toBe(pence);
		}
	);
});

describe('splitYearlyPayPence', () => {
	// Worked by hand from £35,000: ÷ 12 = £2,916.666…, which rounds up, and ÷ 26 =
	// £1,346.153…, which rounds down
	it.for([
		{ paydays: 12, expectedPence: 291_667 },
		{ paydays: 26, expectedPence: 134_615 }
	])(
		'should split £35,000 over $paydays paydays to the nearest penny',
		({ paydays, expectedPence }) => {
			expect(splitYearlyPayPence(3_500_000, paydays)).toBe(expectedPence);
		}
	);

	it('should give 0 for no pay', () => {
		expect(splitYearlyPayPence(0, 12)).toBe(0);
	});

	it('should round an exact half penny up', () => {
		// £30,000.06 ÷ 12 is exactly £2,500.005
		expect(splitYearlyPayPence(3_000_006, 12)).toBe(250_001);
	});
});

describe('averagePerPeriodPence', () => {
	// Worked by hand from £35,000: ÷ 12 = £2,916.666…, which rounds up, and ÷ 26 =
	// £1,346.153…, which rounds down
	it.for([
		{ periods: 12, expectedPence: 291_667 },
		{ periods: 26, expectedPence: 134_615 }
	])(
		'should average £35,000 over $periods periods to the nearest penny',
		({ periods, expectedPence }) => {
			expect(averagePerPeriodPence(3_500_000, periods)).toBe(expectedPence);
		}
	);

	it('should give 0 for a total of 0', () => {
		expect(averagePerPeriodPence(0, 12)).toBe(0);
	});

	it('should round an exact half penny up', () => {
		// £30,000.06 ÷ 12 is exactly £2,500.005
		expect(averagePerPeriodPence(3_000_006, 12)).toBe(250_001);
	});
});
