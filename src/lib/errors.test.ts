import { describe, expect, it } from 'vitest';
import { noSuchDCodeMessage, taxCodeFormatMessage, taxCodeLetterMissingMessage } from './errors.ts';

describe('noSuchDCodeMessage', () => {
	it('should name the digit in the message', () => {
		expect(noSuchDCodeMessage(2, false)).toBe(
			'There is no D2 code for England, Wales or Northern Ireland.'
		);
	});

	it('should name a Scottish code with its S, and Scotland', () => {
		expect(noSuchDCodeMessage(4, true)).toBe('There is no SD4 code for Scotland.');
	});
});

describe('taxCodeLetterMissingMessage', () => {
	it('should give an example with no S outside Scotland', () => {
		expect(taxCodeLetterMissingMessage(false)).toBe(
			'Add the letter that follows the number, such as 1257L.'
		);
	});

	it('should give an example that starts with S for Scotland', () => {
		expect(taxCodeLetterMissingMessage(true)).toBe(
			'Add the letter that follows the number, such as S1257L.'
		);
	});
});

describe('taxCodeFormatMessage', () => {
	it('should give examples with no S outside Scotland', () => {
		expect(taxCodeFormatMessage(false)).toBe(
			'Enter the tax code as it appears on your payslip, such as 1257L, K475, BR or 1257L M1.'
		);
	});

	it('should give examples that start with S, and the emergency code, for Scotland', () => {
		expect(taxCodeFormatMessage(true)).toBe(
			'Enter the tax code as it appears on your payslip, such as S1257L, SK475, SBR or 1257L M1.'
		);
	});
});
