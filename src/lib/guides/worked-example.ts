// What the guides' figures share: each guide's module works its examples through the site's own
// calculators, and a page shows the figures or one message in their place.

import type { TakeHome } from '#lib/calculators/results.ts';
import type { TaxCode } from '#lib/payroll/tax-code.ts';
import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { TAKE_HOME_LABEL } from '#lib/calculators/results.ts';
import { readTaxCode } from '#lib/payroll/tax-code.ts';

/** Holds one line of an example's pay, for a month and for the year. */
export interface PayExampleLine {
	/** The line's name, as the calculator's results table gives it */
	readonly label: string;
	/** The figure on the payslip most months show */
	readonly monthlyPence: number;
	readonly yearlyPence: number;
}

/**
 * Hands back what a calculator worked out for a guide's example.
 * @throws An error with the calculator's message, when it could not work the example out
 */
export function worked<T>(result: Result<T>): T {
	if (!result.success) {
		throw new Error(result.error);
	}
	return result.data;
}

/**
 * Reads a tax code for a guide's example, as the calculator's tax code field reads it.
 * @param text - The code as someone types it, such as `K475` or `1257L M1`, never blank
 * @throws An error with the field's message, when the year or the nation does not take the code
 */
export function typedTaxCode(text: string, taxYear: TaxYear, isScottish: boolean): TaxCode {
	const taxCode = worked(readTaxCode(text, [taxYear], isScottish));
	if (taxCode === undefined) {
		throw new Error('An example needs a tax code.');
	}
	return taxCode;
}

/**
 * Builds a guide's figures, which come from several examples.
 * @param build - Works every example out, through `worked` and `typedTaxCode`
 * @returns The figures, or the message of the first example that a calculator could not work out
 */
export function guideFigures<T>(build: () => T): Result<T> {
	try {
		return { success: true, data: build() };
	} catch (e: unknown) {
		return { success: false, error: e instanceof Error ? e.message : String(e) };
	}
}

/**
 * Picks the lines of a monthly example that a guide's table shows, from gross pay down to
 * take-home pay, as the calculator's results table names and orders them.
 * @param takeHome - The results for monthly pay, whose first two columns are the year and the
 *   payslip most months show
 */
export function payExampleLines({ lines }: Pick<TakeHome, 'lines'>): readonly PayExampleLine[] {
	const lastIndex = lines.findIndex(({ label }) => label === TAKE_HOME_LABEL);
	return lines.slice(0, lastIndex + 1).map(({ label, valuesPence }) => ({
		label,
		monthlyPence: valuesPence[1],
		yearlyPence: valuesPence[0]
	}));
}
