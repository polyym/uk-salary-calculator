import type { PayFigures } from '#lib/payroll/payroll.ts';
import { FULL_RATE_BP, SHARE_STEP_BP } from '#lib/constants.ts';
import { TAKE_HOME_LABEL, type ResultsLine } from './results.ts';

/** Holds one part of a year's gross pay: take-home pay, or something taken from the pay. */
export interface PayShare {
	/** Names the part for the page, which draws each kind its own way */
	readonly kind:
		| 'take-home'
		| 'income-tax'
		| 'national-insurance'
		| 'pension'
		| 'student-loan'
		| 'postgraduate-loan';
	/** The part's name, as its line in the results table has it */
	readonly label: string;
	/** Whole pence, 0 or more */
	readonly amountPence: number;
	/** The part's share of gross pay in basis points, a whole number of `SHARE_STEP_BP` */
	readonly shareBp: number;
}

// Take-home pay first, then what is taken from the pay, largest first on most salaries: the
// app's own order. Each label is its line's label in the results table, which decides whether
// the part shows
const PARTS: readonly {
	readonly kind: PayShare['kind'];
	readonly label: string;
	readonly figure: keyof PayFigures;
}[] = [
	{ kind: 'take-home', label: TAKE_HOME_LABEL, figure: 'takeHomePence' },
	{ kind: 'income-tax', label: 'Income tax', figure: 'incomeTaxPence' },
	{ kind: 'national-insurance', label: 'National Insurance', figure: 'nationalInsurancePence' },
	{ kind: 'pension', label: 'Pension', figure: 'pensionPence' },
	{ kind: 'student-loan', label: 'Student loan', figure: 'studentLoanPence' },
	{ kind: 'postgraduate-loan', label: 'Postgraduate loan', figure: 'postgraduateLoanPence' }
];

/**
 * Splits a year's gross pay into take-home pay and each thing taken from the pay, with each
 * part's share of the gross. A part shows when the results table has its line, so a loan that
 * is ticked and takes nothing is listed at 0%, and a line the table leaves out is always £0.
 * The parts then add up to the gross pay, as `PayFigures.takeHomePence` is defined. HMRC's part
 * of a relief at source contribution is not taken from pay, so it is no part. The shares are
 * rounded to `SHARE_STEP_BP` by the largest remainder method, so that they total exactly 100%:
 * each is rounded down, and the steps left over go to the parts that lost most, the earlier
 * part on a tie.
 * @param year - A year's figures added up, for one job or two
 * @param lines - The lines of that year's results table
 * @returns The parts in the order the page shows them, and none for a year with no gross pay
 */
export function grossPayShares(
	year: PayFigures,
	lines: readonly ResultsLine[]
): readonly PayShare[] {
	const grossPayPence = year.grossPayPence;
	if (grossPayPence === 0) {
		return [];
	}
	const steps = FULL_RATE_BP / SHARE_STEP_BP;
	const parts = PARTS.filter(({ label }) => lines.some((line) => line.label === label)).map(
		({ kind, label, figure }) => {
			const amountPence = year[figure];
			return {
				kind,
				label,
				amountPence,
				wholeSteps: Math.floor((amountPence * steps) / grossPayPence),
				remainder: (amountPence * steps) % grossPayPence
			};
		}
	);
	const stepsLeft = steps - parts.reduce((sum, { wholeSteps }) => sum + wholeSteps, 0);
	// A stable sort, so that parts with the same remainder stay in page order
	const roundedUp = new Set(
		parts.toSorted((first, second) => second.remainder - first.remainder).slice(0, stepsLeft)
	);
	return parts.map((part) => ({
		kind: part.kind,
		label: part.label,
		amountPence: part.amountPence,
		shareBp: (part.wholeSteps + (roundedUp.has(part) ? 1 : 0)) * SHARE_STEP_BP
	}));
}
