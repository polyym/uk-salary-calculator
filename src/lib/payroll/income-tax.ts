import type { PayFrequency, TaxBand, TaxYear } from '#lib/tax-years.ts';
import type { TaxCode } from './tax-code.ts';
import {
	FULL_RATE_BP,
	OVERRIDING_LIMIT_BP,
	PAYE_UNITS_PER_PENNY,
	PENCE_PER_POUND,
	TAX_TABLE_MONTHS,
	TAX_TABLE_WEEKS
} from '#lib/constants.ts';
import { incomeTaxBands } from '#lib/tax-years.ts';
import { freePayToDatePence, personalAllowanceAfterTaperPence } from './tax-code.ts';

interface PaydayTaxInput {
	/**
	 * Pay for income tax in the tax year up to and including this payday, in whole pence. For
	 * a payday taxed alone, that payday's pay alone.
	 */
	readonly payToDatePence: number;
	/**
	 * Tax deducted on the tax year's earlier paydays, less any refunds, in whole pence: 0 on
	 * the first payday and on a payday taxed alone.
	 */
	readonly taxDeductedPence: number;
	/** A flat-rate code must have passed `checkTaxCodeForYear` for the year and nation of `bands` */
	readonly taxCode: TaxCode;
	readonly payFrequency: PayFrequency;
	/**
	 * The tax table's week, 1 to 52, or month, 1 to 12. Two-weekly pay uses weeks 2, 4, 6
	 * and so on, and four-weekly pay weeks 4, 8, 12 and so on. A payday taxed alone uses the
	 * first payday's table: week 1, 2 or 4 for weekly, two-weekly or four-weekly pay, and
	 * month 1 for monthly pay.
	 */
	readonly tableNumber: number;
	/**
	 * The year's bands for the code's nation, as `incomeTaxBands` picks them: limits of a year's
	 * taxable pay, lowest first
	 */
	readonly bands: readonly TaxBand[];
}

interface TaxablePayInput {
	/**
	 * Pay for income tax in whole pence: pay to date, or one payday's pay for a payslip's
	 * taxable pay line
	 */
	readonly payForTaxPence: number;
	readonly taxCode: TaxCode;
	readonly payFrequency: PayFrequency;
	/**
	 * The tax table's week or month, as in `PaydayTaxInput`. A payslip's line uses the first
	 * payday's table, week 1, 2 or 4 or month 1, so that it does not grow through the year.
	 */
	readonly tableNumber: number;
}

/** Holds a tax year's income as the tax owed for the year uses it, in whole pence, 0 or more. */
export interface YearIncome {
	/**
	 * Net income: the year's gross pay less salary sacrifices and net pay contributions (Income
	 * Tax Act 2007, section 23 step 1; Finance Act 2004, section 193(2))
	 */
	readonly netIncomePence: number;
	/**
	 * Adjusted net income: net income less gross relief at source contributions as well, which
	 * the taper of the personal allowance uses (Income Tax Act 2007, section 58)
	 */
	readonly adjustedNetIncomePence: number;
}

interface TaxAtRate {
	readonly rateBp: number;
	/** The part of the year's taxable income in this rate's band */
	readonly taxableIncomePence: number;
	/** The tax on that part in whole pence, rounded down */
	readonly taxPence: number;
}

/** Holds the income tax owed for a tax year and the working behind it. */
export interface TaxOwed {
	/** The personal allowance after the taper, always a whole number of pounds */
	readonly personalAllowancePence: number;
	/** Net income less the personal allowance, with its pence kept, and never below 0 */
	readonly taxableIncomePence: number;
	/** One row for each rate with taxable income in its band, lowest rate first */
	readonly bands: readonly TaxAtRate[];
	/** The rows' tax added up */
	readonly taxPence: number;
}

/**
 * Works out one payday's income tax for any kind of tax code, as HMRC's Specification for
 * PAYE Tax Table Routines v24.0 sets out: the tax due is tax to date less the tax already
 * deducted (paragraph 4.5.1). A suffix code (L, M, N, T or 0T) takes free pay to date from
 * pay to date, and a K code adds the same figure as additional pay (paragraphs 4.3.1 to
 * 4.3.3); the tax on both then uses band limits scaled to the table week or month, and
 * taxable pay to date that reaches a limit, rounded up to the pound, but goes no further
 * stays in that limit's band (definitions 9 to 11 and paragraphs 4.4.3 and 4.4.4). BR and
 * the D codes tax pay to date, cut to whole pounds, at one band's rate (paragraphs 5.2 to 5.5
 * and 6.2 to 6.5), and NT takes no tax (paragraph 7.4). A code starting with S is worked the
 * same way on the Scottish bands (paragraph 1.3). A W1, M1 or X code taxes each
 * payday alone, and every code taxes the extra payday, week 53, 54 or 56, alone
 * (paragraphs 8.1 to 8.3, 9.1, 9.2, 10.1, 10.2, 11.1 and 14.1): pass that payday's pay as
 * pay to date, 0 as tax deducted and the first payday's table. It does not apply paragraph
 * 4.5.2's overriding limit, which `overridingLimitPence` gives. It gives what a payslip
 * deducts, not the tax owed for the year, which `taxOwedForYear` gives.
 * @returns Whole pence: the tax to deduct, or a refund when negative. Tax to date is 0
 *   while free pay to date covers pay to date (paragraph 4.3.3)
 */
export function paydayTaxPence({ taxDeductedPence, ...payday }: PaydayTaxInput): number {
	return taxToDatePence(payday) - taxDeductedPence;
}

/**
 * Works out the most income tax one payday may take: 50% of its pay for income tax,
 * rounded down to the penny (paragraphs 4.5.2, 8.3 and 14.1 and Appendix A of HMRC's
 * Specification for PAYE Tax Table Routines v24.0; regulations 23(5) and 28(5) of the
 * Income Tax (Pay As You Earn) Regulations 2003). The limit applies only when tax is due,
 * never to a refund.
 * @param payForTaxPence - The payday's pay for income tax in whole pence, 0 or more
 * @returns Whole pence, and 0 for no pay
 */
export function overridingLimitPence(payForTaxPence: number): number {
	// HMRC cuts the limit to four decimal places of a pound and then rounds down to the
	// penny. Half of whole pence is whole or ends in half a penny, so rounding down once
	// gives the same answer
	return Math.floor((payForTaxPence * OVERRIDING_LIMIT_BP) / FULL_RATE_BP);
}

/**
 * Tells whether the extra payday, week 53, 54 or 56, takes no tax under CWG2 2026 to 2027
 * paragraph 1.13.1: on a cumulative suffix code (L, M, N, T or 0T, with or without C or S),
 * when free pay to date at table week 52 is at least the year's pay for income tax. Every
 * other code taxes the extra payday alone.
 * @param yearPayForTaxPence - The year's pay for income tax in whole pence, the extra
 *   payday's included: pay after any salary sacrifice or net pay contribution. Paragraph
 *   1.13.1 says "total pay for the year" without saying whether a net pay contribution comes
 *   off first; the app takes it off, as it does for the tax on every other payday
 */
export function isExtraPaydayFreeOfTax(yearPayForTaxPence: number, taxCode: TaxCode): boolean {
	if (taxCode.kind !== 'suffix' || !taxCode.isCumulative) {
		return false;
	}
	// Only weekly, two-weekly and four-weekly pay have an extra payday, and all three use the
	// weekly tables, so table week 52 is 52 times the week 1 value for each
	const yearFreePayPence = freePayToDatePence({
		codeNumber: taxCode.codeNumber,
		payFrequency: 'weekly',
		tableNumber: TAX_TABLE_WEEKS
	});
	return yearFreePayPence >= yearPayForTaxPence;
}

/**
 * Works out taxable pay at a tax table week or month: a suffix code's pay less free pay to
 * date at that table, and 0 when free pay is larger; a K code's pay plus additional pay to
 * date; and the whole pay for BR, a D code and NT (paragraphs 4.3.2, 4.3.3, 5.3, 6.3 and 7.3
 * of HMRC's Specification for PAYE Tax Table Routines v24.0). On pay to date it gives the
 * taxable pay to date that PAYE charges a suffix or K code's tax on. On one payday's pay and the
 * first payday's table it gives the line a payslip shows, which no deduction uses.
 * @returns Whole pence, not cut to whole pounds, and 0 or more
 */
export function taxablePayPence({
	payForTaxPence,
	taxCode,
	payFrequency,
	tableNumber
}: TaxablePayInput): number {
	switch (taxCode.kind) {
		case 'suffix': {
			const freePayPence = freePayToDatePence({
				codeNumber: taxCode.codeNumber,
				payFrequency,
				tableNumber
			});
			return Math.max(0, payForTaxPence - freePayPence);
		}
		case 'k': {
			const additionalPayPence = freePayToDatePence({
				codeNumber: taxCode.codeNumber,
				payFrequency,
				tableNumber
			});
			return payForTaxPence + additionalPayPence;
		}
		case 'flat-rate':
		case 'no-tax': {
			return payForTaxPence;
		}
		default: {
			// Never reached: switch-exhaustiveness-check makes every kind of code a case above
			return taxCode;
		}
	}
}

/**
 * Works out the income tax owed for a whole tax year, as section 23 of the Income Tax Act 2007
 * sets out for someone whose only relief is a pension contribution, with no Blind Person's
 * Allowance or tax reductions: net income less the personal allowance after the taper on
 * adjusted net income (sections 35 and 58), charged on the year's bands for the nation. Taxable
 * income keeps its pence, and taxable income at a band's limit stays in that band. A relief
 * at source contribution lowers adjusted net income but not net income, and
 * `reliefToClaimPence` works out the relief it gives above the basic rate, so the bands here
 * keep their own limits. It is not what payslips deduct: `paydayTaxPence` takes free pay
 * from the tax code, scales the limits to each payday and cuts taxable pay to whole pounds,
 * so a year of payslips can differ by a few pounds, and by more in a year with an extra
 * payday. `taxOnBandsPence` is its deliberate twin, which rounds once on the total rather
 * than on each row.
 * @param isScottish - True to charge the Scottish bands
 * @returns Whole pence in every amount, with no rows and 0 of tax while the allowance
 *   covers net income. The total is the rows' tax, each rounded down to the penny, added
 *   up. With bands a whole number of pounds wide and rates in whole percent, as in every
 *   year offered, only the top row can hold a part penny before rounding, so the total is
 *   also the year's tax rounded down once
 */
export function taxOwedForYear(
	{ netIncomePence, adjustedNetIncomePence }: YearIncome,
	taxYear: Pick<
		TaxYear,
		'personalAllowancePence' | 'taperThresholdPence' | 'restOfUkBands' | 'scottishBands'
	>,
	isScottish: boolean
): TaxOwed {
	const personalAllowancePence = personalAllowanceAfterTaperPence(adjustedNetIncomePence, taxYear);
	const taxableIncomePence = Math.max(0, netIncomePence - personalAllowancePence);
	const rows: TaxAtRate[] = [];
	let taxPence = 0;
	let lowerPence = 0;
	for (const band of incomeTaxBands(taxYear, isScottish)) {
		const upperPence = Math.min(taxableIncomePence, band.upToPence ?? taxableIncomePence);
		if (upperPence > lowerPence) {
			const incomeInBandPence = upperPence - lowerPence;
			const bandTaxPence = Math.floor((incomeInBandPence * band.rateBp) / FULL_RATE_BP);
			rows.push({
				rateBp: band.rateBp,
				taxableIncomePence: incomeInBandPence,
				taxPence: bandTaxPence
			});
			taxPence += bandTaxPence;
		}
		lowerPence = upperPence;
	}
	return { personalAllowancePence, taxableIncomePence, bands: rows, taxPence };
}

/**
 * Works out the income tax on a year's taxable income on one set of bands, with every band's
 * tax added up in pence times basis points and rounded down to the penny once (Income Tax Act
 * 2007, section 23 step 3). `taxOwedForYear` is its deliberate twin: it rounds each band's
 * tax down and adds the rows the page shows, which gives the same total while every limit is
 * a whole number of pounds. Limits raised by relief at source contributions carry pence, and
 * rounding each row could then lose a penny, so such limits need this one.
 * @param taxableIncomePence - Whole pence, 0 or more, its pence kept
 * @param bands - Limits of a year's taxable income, lowest first, which may carry pence;
 *   taxable income at a limit stays in that band
 * @returns Whole pence, and 0 for no taxable income
 */
export function taxOnBandsPence(taxableIncomePence: number, bands: readonly TaxBand[]): number {
	let scaledTax = 0;
	let lowerPence = 0;
	for (const band of bands) {
		const upperPence = band.upToPence ?? taxableIncomePence;
		scaledTax += Math.max(0, Math.min(taxableIncomePence, upperPence) - lowerPence) * band.rateBp;
		lowerPence = upperPence;
	}
	return Math.floor(scaledTax / FULL_RATE_BP);
}

/** Works out tax to date on one payday in whole pence, 0 or more. */
function taxToDatePence({
	payToDatePence,
	taxCode,
	payFrequency,
	tableNumber,
	bands
}: Omit<PaydayTaxInput, 'taxDeductedPence'>): number {
	if (taxCode.kind === 'flat-rate') {
		// Whole pounds at a whole-percent rate give whole pence, so rounding down changes
		// nothing for the rates offered
		return Math.floor(
			(wholePoundsPence(payToDatePence) * bands[taxCode.bandIndex].rateBp) / FULL_RATE_BP
		);
	}
	if (taxCode.kind === 'no-tax') {
		return 0;
	}
	const taxablePence = taxablePayPence({
		payForTaxPence: payToDatePence,
		taxCode,
		payFrequency,
		tableNumber
	});
	const tablePeriods = payFrequency === 'monthly' ? TAX_TABLE_MONTHS : TAX_TABLE_WEEKS;
	// The band below: its yearly limit, and the tax at its limit in pence times basis
	// points, then both scaled to this table week or month and cut to ten-thousandths of a
	// pound (definitions 9 and 11). All 0 below the first band
	let yearlyLimitBelowPence = 0;
	let yearlyTaxBelowPenceBp = 0;
	let limitBelowUnits = 0;
	let taxBelowUnits = 0;
	let rateBp = 0;
	for (const band of bands) {
		rateBp = band.rateBp;
		if (band.upToPence === undefined) {
			break;
		}
		const limitUnits = Math.floor(
			(band.upToPence * PAYE_UNITS_PER_PENNY * tableNumber) / tablePeriods
		);
		// Unrounded taxable pay against the limit rounded up to the pound (definition 10
		// and paragraph 4.4.3)
		const limitTestPence =
			Math.ceil(limitUnits / (PAYE_UNITS_PER_PENNY * PENCE_PER_POUND)) * PENCE_PER_POUND;
		if (taxablePence <= limitTestPence) {
			break;
		}
		yearlyTaxBelowPenceBp += (band.upToPence - yearlyLimitBelowPence) * band.rateBp;
		yearlyLimitBelowPence = band.upToPence;
		limitBelowUnits = limitUnits;
		taxBelowUnits = Math.floor(
			(yearlyTaxBelowPenceBp * PAYE_UNITS_PER_PENNY * tableNumber) / (FULL_RATE_BP * tablePeriods)
		);
	}
	// Whole pounds for the formula only; the loop above chose the band on the pay before the cut
	const roundedTaxableUnits = wholePoundsPence(taxablePence) * PAYE_UNITS_PER_PENNY;
	// HMRC cuts the formula to four decimal places of a pound and then rounds down to the
	// penny. The second step makes the first change nothing, so the code divides once
	return Math.floor(
		(taxBelowUnits * FULL_RATE_BP + (roundedTaxableUnits - limitBelowUnits) * rateBp) /
			(FULL_RATE_BP * PAYE_UNITS_PER_PENNY)
	);
}

/**
 * Cuts pay to the whole pound below, as HMRC does before charging tax: taxable pay to date
 * on a suffix or K code (paragraph 4.4.4 of HMRC's Specification for PAYE Tax Table
 * Routines v24.0), and pay to date on BR and the D codes (paragraphs 5.2 to 5.5 and 6.2 to 6.5).
 * @param pence - Whole pence, 0 or more
 */
function wholePoundsPence(pence: number): number {
	return Math.floor(pence / PENCE_PER_POUND) * PENCE_PER_POUND;
}
