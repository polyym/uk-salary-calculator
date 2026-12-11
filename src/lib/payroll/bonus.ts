import type { Result } from '#lib/result.ts';
import { parsePounds } from '#lib/money.ts';

/** Holds a one-off bonus, paid with one payday's salary as one payment. */
export interface Bonus {
	/** Whole pence, more than 0, since a blank or £0 bonus field means no bonus */
	readonly amountPence: number;
	/**
	 * The payday it is paid with, a payday the year has: 1 to 12, 13, 26 or 52 for an ordinary
	 * payday, and one more for the extra payday
	 */
	readonly paydayNumber: number;
	/**
	 * True when the scheme counts the bonus as pensionable pay, which a percentage of gross pay
	 * is worked on; qualifying earnings count it whatever this says
	 */
	readonly isPensionable: boolean;
}

/** Holds the bonus fields as the visitor left them. */
interface BonusEntries {
	readonly amountText: string;
	/** The payday picked, as `pickedPaydayNumber` gives it */
	readonly paydayNumber: number;
	/** True when the pensionable box is ticked, which counts only on a percentage of gross pay */
	readonly isPensionableTicked: boolean;
	/** True when the pension is a percentage of gross pay */
	readonly isOnGrossPay: boolean;
}

/**
 * Reads a bonus amount as typed, as `parsePounds` does, except that blank text is £0: the bonus
 * is the one optional amount, and £0 is no bonus. It never throws.
 * @returns Whole pence, 0 or more; or the message to show beside the field
 */
export function readBonusAmount(text: string): Result<number> {
	return text.trim() === '' ? { success: true, data: 0 } : parsePounds(text);
}

/**
 * Says whether the payday a bonus is paid with is needed, and so asked for: for any amount but
 * blank text or £0. Text that cannot be read counts, as it is most often an amount part typed.
 */
export function isBonusPaydayNeeded(amountText: string): boolean {
	const amount = readBonusAmount(amountText);
	return !amount.success || amount.data > 0;
}

/**
 * Reads the bonus fields. A blank or £0 amount is no bonus, and the pensionable tick counts only
 * on a percentage of gross pay. It never throws.
 * @returns The bonus; undefined for none; or the amount's message
 */
export function readBonus(entries: BonusEntries): Result<Bonus | undefined> {
	const amount = readBonusAmount(entries.amountText);
	if (!amount.success) {
		return amount;
	}
	if (amount.data === 0) {
		return { success: true, data: undefined };
	}
	return {
		success: true,
		data: {
			amountPence: amount.data,
			paydayNumber: entries.paydayNumber,
			isPensionable: entries.isOnGrossPay && entries.isPensionableTicked
		}
	};
}
