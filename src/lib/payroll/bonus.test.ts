import { describe, expect, it } from 'vitest';
import { AMOUNT_FORMAT_MESSAGE, amountTooLargeMessage } from '#lib/errors.ts';
import { LONG_DIGITS_TEXT, LONG_INPUT_TIMEOUT_MS, LONG_LETTERS_TEXT } from '#lib/testing.ts';
import { isBonusPaydayNeeded, readBonus, readBonusAmount } from './bonus.ts';

// A bonus of £5,000 with the third payday, ticked as pensionable on a percentage of gross pay.
// Each test changes what it tests
const ENTRIES = {
	amountText: '5000',
	paydayNumber: 3,
	isPensionableTicked: true,
	isOnGrossPay: true
};

describe('readBonusAmount', () => {
	// The bonus is the one optional amount, so blank is £0
	it.for([
		{ text: '', pence: 0 },
		{ text: '  ', pence: 0 },
		{ text: '0', pence: 0 },
		{ text: '5000', pence: 500_000 },
		{ text: '£1,250.50', pence: 125_050 }
	])('should read "$text" as $pence pence', ({ text, pence }) => {
		expect(readBonusAmount(text)).toEqual({ success: true, data: pence });
	});

	it('should refuse text that cannot be read', () => {
		expect(readBonusAmount('five')).toEqual({ success: false, error: AMOUNT_FORMAT_MESSAGE });
	});

	it.for([
		{
			label: 'a run of 100,000 digits',
			text: LONG_DIGITS_TEXT,
			error: amountTooLargeMessage('£10,000,000.00')
		},
		{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT, error: AMOUNT_FORMAT_MESSAGE }
	])('should refuse $label quickly', { timeout: LONG_INPUT_TIMEOUT_MS }, ({ text, error }) => {
		expect(readBonusAmount(text)).toEqual({ success: false, error });
	});
});

describe('isBonusPaydayNeeded', () => {
	// Text that cannot be read counts, as it is most often an amount part typed
	it.for([
		{ text: '', expected: false },
		{ text: '  ', expected: false },
		{ text: '0', expected: false },
		{ text: '0.00', expected: false },
		{ text: '0.01', expected: true },
		{ text: '5000', expected: true },
		{ text: '£', expected: true },
		{ text: 'five', expected: true }
	])('should give $expected for "$text"', ({ text, expected }) => {
		expect(isBonusPaydayNeeded(text)).toBe(expected);
	});
});

describe('readBonus', () => {
	it('should read the bonus with its payday', () => {
		expect(readBonus(ENTRIES)).toEqual({
			success: true,
			data: { amountPence: 500_000, paydayNumber: 3, isPensionable: true }
		});
	});

	it.for([{ text: '' }, { text: ' ' }, { text: '0' }])(
		'should give no bonus for "$text"',
		({ text }) => {
			expect(readBonus({ ...ENTRIES, amountText: text })).toEqual({
				success: true,
				data: undefined
			});
		}
	);

	it('should refuse an amount that cannot be read', () => {
		expect(readBonus({ ...ENTRIES, amountText: 'five' })).toEqual({
			success: false,
			error: AMOUNT_FORMAT_MESSAGE
		});
	});

	// The tick counts only on a percentage of gross pay, the one base that leaves a bonus out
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
		'should make the bonus pensionable $isPensionable when $label',
		({ isPensionableTicked, isOnGrossPay, isPensionable }) => {
			expect(readBonus({ ...ENTRIES, isPensionableTicked, isOnGrossPay })).toEqual({
				success: true,
				data: { amountPence: 500_000, paydayNumber: 3, isPensionable }
			});
		}
	);
});
