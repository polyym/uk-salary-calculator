import type { Result } from './result.ts';

/**
 * Holds 100,000 digits, text far longer than anyone types, for the tests that a reader turns it
 * away quickly. On a recent desktop computer a reader takes about a millisecond at most on this
 * or on LONG_LETTERS_TEXT, where a pattern that backtracks would take seconds.
 */
export const LONG_DIGITS_TEXT = '9'.repeat(100_000);

/** Holds 100,000 letters, the other long text the readers are tested on. */
export const LONG_LETTERS_TEXT = 'a'.repeat(100_000);

/** Gives a test on a long text one second, far more than a reader needs. */
export const LONG_INPUT_TIMEOUT_MS = 1000;

/** Gives a test that sweeps many salaries 30 seconds, not Vitest's default 5. */
export const SWEEP_TIMEOUT_MS = 30_000;

/**
 * Hands back a value that a test expects to be there.
 * @throws An error with a plain message when the value is null or undefined, which fails the test
 */
export function must<T>(value: T | null | undefined): T {
	if (value === null || value === undefined) {
		throw new Error('A value the test relies on is missing');
	}
	return value;
}

/**
 * Hands back the data of a result that a test expects to succeed.
 * @throws An error with the result's message when the result failed, which fails the test
 */
export function mustSucceed<T>(result: Result<T>): T {
	if (!result.success) {
		throw new Error(result.error);
	}
	return result.data;
}
