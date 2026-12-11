import type { PeriodAmount } from '#lib/money.ts';
import type { Result } from '#lib/result.ts';
import type {
	AmountPeriod,
	PayFrequency,
	PensionThresholds,
	TaxBand,
	TaxYear
} from '#lib/tax-years.ts';
import { FULL_RATE_BP } from '#lib/constants.ts';
import { PENSION_RATE_MESSAGE } from '#lib/errors.ts';
import { amountPerPaydayPence, parseHundredths, parsePositivePounds } from '#lib/money.ts';
import { taxOnBandsPence } from './income-tax.ts';

export type PensionType =
	'automatic-enrolment' | 'employer-scheme' | 'salary-sacrifice' | 'personal-pension';

/** Names how a contribution meets tax: salary sacrifice, or the relief method of the other three. */
export type PensionRelief = 'salary-sacrifice' | 'net-pay' | 'relief-at-source';

/** Names the pay a percentage contribution is worked on. */
export type PensionBase = 'gross-pay' | 'qualifying-earnings';

interface PercentageContribution {
	readonly kind: 'percentage';
	/** More than 0 and up to 10,000, such as 525 for 5.25% */
	readonly rateBp: number;
	/** Always qualifying earnings for automatic enrolment */
	readonly base: PensionBase;
}

/** Describes a fixed amount: more than £0 for its period, and the gross amount under relief at source. */
interface FixedContribution extends PeriodAmount {
	readonly kind: 'fixed';
}

export interface Pension {
	readonly type: PensionType;
	/** As `PENSION_TYPE_RULES` sets it for the type, or the one picked */
	readonly relief: PensionRelief;
	readonly contribution: PercentageContribution | FixedContribution;
}

/** Holds what a type sets for itself, and 'picked' where the visitor picks. */
interface PensionTypeRules {
	readonly relief: PensionRelief | 'picked';
	readonly base: PensionBase | 'picked';
}

/** Holds the pension fields as the visitor left them. */
export interface PensionEntries {
	readonly type: PensionType | 'none';
	/** Net pay or relief at source, which only a type that lets the visitor pick uses */
	readonly pickedRelief: Exclude<PensionRelief, 'salary-sacrifice'>;
	readonly contributionKind: Pension['contribution']['kind'];
	/** The percentage as typed, read for a percentage */
	readonly rateText: string;
	/** The base of a percentage, which only a type that lets the visitor pick uses */
	readonly pickedBase: PensionBase;
	/** The amount as typed, read for a fixed amount */
	readonly amountText: string;
	readonly amountPeriod: AmountPeriod;
}

/** Holds one payday's pay as the pension sees it. */
interface PensionablePay {
	/**
	 * Everything the payday pays, before any salary sacrifice, which qualifying earnings are
	 * worked from (Pensions Act 2008, section 13(3))
	 */
	readonly grossPayPence: number;
	/**
	 * The part of it the scheme counts, which a percentage of gross pay is worked on: basic pay
	 * at least, since the employer and the scheme decide what else counts (the Pensions
	 * Regulator's detailed guidance no. 4, paragraphs 54 and 58)
	 */
	readonly pensionablePayPence: number;
}

export type AutomaticEnrolmentNote = 'none' | 'below-earnings-trigger' | 'below-lower-limit';

interface ReliefToClaimInput {
	/** The year's taxable income for the tax owed, in whole pence, not cut to whole pounds */
	readonly taxableIncomePence: number;
	/** The year's gross relief at source contributions, HMRC's part included */
	readonly reliefAtSourceContributionsPence: number;
	/** The year's bands for the taxpayer's nation, as `incomeTaxBands` picks them, lowest first */
	readonly bands: readonly TaxBand[];
	/** The place of the basic rate among them, as `basicRateBandIndex` gives it */
	readonly basicRateBandIndex: number;
}

/**
 * Holds what each type sets for itself. Salary sacrifice has no relief method, since the pay
 * given up is never taxed (HMRC's "Salary sacrifice for employers", "Overview"). A personal
 * pension always uses relief at source, since net pay is open only to a scheme run through the
 * employer (HMRC's Pensions Tax Manual, PTM044230, "Schemes that can use net pay
 * arrangements", and PTM044220). Automatic enrolment always works on qualifying earnings
 * (Pensions Act 2008, section 13), while the other types may work on gross pay instead
 * (section 20(1)).
 */
export const PENSION_TYPE_RULES: Readonly<Record<PensionType, PensionTypeRules>> = {
	'automatic-enrolment': { relief: 'picked', base: 'qualifying-earnings' },
	'employer-scheme': { relief: 'picked', base: 'picked' },
	'salary-sacrifice': { relief: 'salary-sacrifice', base: 'picked' },
	'personal-pension': { relief: 'relief-at-source', base: 'picked' }
};

/**
 * Holds the pension group's starting type, contribution and base, the three choices a form can
 * bind: no pension, and once a type is picked, a percentage of gross pay. The app's own choice.
 */
export const PENSION_STARTING_CHOICES: {
	readonly type: PensionType | 'none';
	readonly contributionKind: Pension['contribution']['kind'];
	readonly base: PensionBase;
} = { type: 'none', contributionKind: 'percentage', base: 'gross-pay' };

/**
 * Reads the pension fields. No pension gives none, whatever is typed. Once a type is picked,
 * the percentage or the fixed amount, whichever the contribution is, is needed, so blank text
 * gets its message, and a fixed amount of £0 gets one too. The relief method, and the base of a
 * percentage, come from `PENSION_TYPE_RULES` where the type sets them, and from the choices
 * where the visitor picks. It never throws.
 * @returns The pension; undefined for no pension; or the percentage's or the amount's message
 */
export function readPension(entries: PensionEntries): Result<Pension | undefined> {
	const { type } = entries;
	if (type === 'none') {
		return { success: true, data: undefined };
	}
	let contribution: Pension['contribution'];
	if (entries.contributionKind === 'percentage') {
		const rate = readPensionRate(entries.rateText);
		if (!rate.success) {
			return rate;
		}
		const base = percentageBase(type, entries.pickedBase);
		contribution = { kind: 'percentage', rateBp: rate.data, base };
	} else {
		const amount = parsePositivePounds(entries.amountText);
		if (!amount.success) {
			return amount;
		}
		contribution = { kind: 'fixed', amountPence: amount.data, amountPeriod: entries.amountPeriod };
	}
	const { relief } = PENSION_TYPE_RULES[type];
	return {
		success: true,
		data: { type, relief: relief === 'picked' ? entries.pickedRelief : relief, contribution }
	};
}

/**
 * Says whether the choices give a percentage of gross pay, on the base `percentageBase` gives
 * for the type: the one contribution worked on pensionable pay.
 */
export function isPercentageOfGrossPay(
	type: PensionType | 'none',
	contributionKind: Pension['contribution']['kind'],
	pickedBase: PensionBase
): boolean {
	return (
		type !== 'none' &&
		contributionKind === 'percentage' &&
		percentageBase(type, pickedBase) === 'gross-pay'
	);
}

/**
 * Reads a pension percentage that someone typed: more than 0 and up to 100, with up to two
 * decimal places and a % sign after it or none. No source limits the rate a scheme may set,
 * and two decimal places cover the rates schemes quote, so the limits are the app's own. It
 * never throws.
 * @returns The rate in basis points, 1 to 10,000, such as 525 for 5.25; or the message to show
 *   beside the field, for blank text too
 */
export function readPensionRate(text: string): Result<number> {
	// A percentage in hundredths is a rate in basis points. One % sign at the end says what the
	// field already does, so it is dropped, as `parsePounds` drops a £ sign
	const rateBp = parseHundredths(text.trim().replace(/%$/, ''));
	if (rateBp === undefined || rateBp <= 0 || rateBp > FULL_RATE_BP) {
		return { success: false, error: PENSION_RATE_MESSAGE };
	}
	return { success: true, data: rateBp };
}

/**
 * Works out one payday's gross pension contribution, the sum that reaches the pension, HMRC's
 * part included under relief at source. A percentage of qualifying earnings is worked on the
 * payday's gross pay, and a percentage of gross pay on its pensionable pay, each to the nearest
 * penny with an exact half penny going up: the Pensions Act 2008 takes contributions however a
 * scheme works them out (section 20(1)), so the rounding is the app's own. A fixed amount goes
 * through `amountPerPaydayPence`. Each payday stands alone, the extra payday, week 53, 54 or
 * 56, included, with nothing carried between paydays (section 20(1)(b) and (c), "relevant pay
 * reference period").
 * @param pay - Under salary sacrifice, the pay before the sacrifice
 * @param thresholds - The year's automatic enrolment figures for the pay frequency
 * @returns Whole pence, and 0 for a percentage while qualifying earnings are £0
 */
export function pensionContributionPence(
	{ contribution }: Pick<Pension, 'contribution'>,
	pay: PensionablePay,
	payFrequency: PayFrequency,
	thresholds: PensionThresholds
): number {
	if (contribution.kind === 'fixed') {
		return amountPerPaydayPence(contribution, payFrequency);
	}
	const basePence =
		contribution.base === 'qualifying-earnings'
			? qualifyingEarningsPence(pay.grossPayPence, thresholds)
			: pay.pensionablePayPence;
	return Math.round((basePence * contribution.rateBp) / FULL_RATE_BP);
}

/**
 * Works out HMRC's part of a relief at source contribution: tax at the basic rate on the gross
 * contribution, which the scheme claims from HMRC, so the worker pays the gross less this part
 * (Finance Act 2004, section 192(1) to (3); HMRC's Pensions Tax Manual, PTM044220, "Making a
 * contribution"). Neither sets a rounding, so it is to the nearest penny with an exact half
 * penny going up, the app's own rule. At 20%, a fifth of whole pence never ends in exactly
 * half a penny, so the worker pays 80% of the gross to the nearest penny either way.
 * @param basicRateBp - The rate of the first band outside Scotland, which the Welsh and Scottish
 *   basic rates equal in every year offered
 * @returns Whole pence, and 0 for no contribution
 */
export function taxReliefAddedPence(grossContributionPence: number, basicRateBp: number): number {
	return Math.round((grossContributionPence * basicRateBp) / FULL_RATE_BP);
}

/**
 * Splits a relief at source contribution: HMRC adds tax at the basic rate, and the worker pays
 * the rest (Finance Act 2004, section 192(1) and (1A)). The split is the same for a Scottish
 * taxpayer at any rate: the scheme claims the Scottish basic rate, and HMRC does not take back
 * the difference from someone who pays the starter rate (HMRC's Pensions Tax Manual,
 * PTM044220).
 * @param taxYear - The year, whose first band outside Scotland has the basic rate, which the
 *   Welsh and Scottish basic rates equal in every year offered
 * @returns Each share of the gross contribution in basis points, the two adding up to 100%
 */
export function reliefAtSourceSharesBp(taxYear: Pick<TaxYear, 'restOfUkBands'>): {
	hmrcBp: number;
	workerBp: number;
} {
	const hmrcBp = taxYear.restOfUkBands[0].rateBp;
	return { hmrcBp, workerBp: FULL_RATE_BP - hmrcBp };
}

/**
 * Works out the relief at source to claim from HMRC for a year above the basic rate: the tax
 * on the year's taxable income, less the tax on it with the basic rate limit and every limit
 * above it raised by the year's gross relief at source contributions (Finance Act 2004, section
 * 192(4), and 192(4A) for a Scottish taxpayer; PTM044220, "Taxpayers subject to tax rates above
 * the relevant rate"; GOV.UK's "Tax on your private pension contributions: tax relief"). The
 * Scottish starter rate limit is below the basic rate limit, so it stays where it is. A
 * Scottish taxpayer then claims 1% of the contributions that income taxed at the intermediate
 * rate covers, 22% at the higher rate, 25% at the advanced rate and 28% at the top rate, and
 * nothing at the starter or basic rate, where the scheme's 20% stands. Both sums go through
 * `taxOnBandsPence`, each rounded down once, since the raised limits carry pence.
 * @returns Whole pence for the year, and 0 with no contributions or when no taxable income
 *   reaches a band above the basic rate's
 */
export function reliefToClaimPence({
	taxableIncomePence,
	reliefAtSourceContributionsPence,
	bands,
	basicRateBandIndex
}: ReliefToClaimInput): number {
	const raisedBands = bands.map((band, index) =>
		band.upToPence === undefined || index < basicRateBandIndex
			? band
			: { ...band, upToPence: band.upToPence + reliefAtSourceContributionsPence }
	);
	return (
		taxOnBandsPence(taxableIncomePence, bands) - taxOnBandsPence(taxableIncomePence, raisedBands)
	);
}

/**
 * Picks the automatic enrolment note for a year's pay with one employer. An employer must enrol
 * a worker automatically only once a payday pays more than the earnings trigger for its pay
 * period, and need not pay in while no payday pays more than the lower limit of qualifying
 * earnings, though the worker can ask to join either way (Pensions Act 2008, section 3(1)(c),
 * (6A) and (6B); SI 2021/314, article 3). GOV.UK says "at least £10,000" where the Act says
 * "more than"; this follows the Act.
 * @param highestPaydayPayPence - The highest gross pay of any payday in the year, the extra
 *   payday included
 * @param thresholds - The year's automatic enrolment figures for the pay frequency
 */
export function automaticEnrolmentNote(
	highestPaydayPayPence: number,
	thresholds: PensionThresholds
): AutomaticEnrolmentNote {
	if (highestPaydayPayPence <= thresholds.qualifyingEarningsLowerLimitPence) {
		return 'below-lower-limit';
	}
	if (highestPaydayPayPence <= thresholds.earningsTriggerPence) {
		return 'below-earnings-trigger';
	}
	return 'none';
}

/**
 * Gives the pay a percentage of the type works on: the base `PENSION_TYPE_RULES` sets for the
 * type, so qualifying earnings for automatic enrolment, and otherwise the base picked.
 */
function percentageBase(type: PensionType, pickedBase: PensionBase): PensionBase {
	const { base } = PENSION_TYPE_RULES[type];
	return base === 'picked' ? pickedBase : base;
}

/**
 * Works out one payday's qualifying earnings: the smaller of its gross pay and the upper limit,
 * less the lower limit (Pensions Act 2008, section 13(1) and (2)), on the figures for its pay
 * period alone.
 * @returns Whole pence, and 0 for pay at or below the lower limit
 */
function qualifyingEarningsPence(grossPayPence: number, thresholds: PensionThresholds): number {
	return Math.max(
		0,
		Math.min(grossPayPence, thresholds.qualifyingEarningsUpperLimitPence) -
			thresholds.qualifyingEarningsLowerLimitPence
	);
}
