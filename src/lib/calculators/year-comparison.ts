import type { PayrollInput } from '#lib/payroll/payroll.ts';
import type { Result } from '#lib/result.ts';
import type { TaxYear } from '#lib/tax-years.ts';
import { findPaydays } from '#lib/payroll/paydays.ts';
import {
	calculateTakeHome,
	type ResultsColumn,
	type ResultsLine,
	type TakeHome
} from './results.ts';

/**
 * Holds what the year comparison needs: the take-home page's input, with two tax years in place
 * of one. The salary, pay frequency, payday date, tax code and options apply to both years.
 */
export interface YearComparisonInput extends Omit<PayrollInput, 'taxYear'> {
	readonly earlierTaxYear: TaxYear;
	/** A different year from the earlier */
	readonly laterTaxYear: TaxYear;
}

/** Holds the table of changes between the two years' yearly figures. */
interface YearChanges {
	/** The earlier year's yearly column, the later year's, then the change */
	readonly columns: readonly ResultsColumn[];
	/**
	 * The lines both years show, each with the earlier year's figure, the later year's, and the
	 * later less the earlier, which is negative for a fall
	 */
	readonly lines: readonly ResultsLine[];
	/** The year's take-home pay in the later year less the earlier, which is negative for a fall */
	readonly takeHomeChangePence: number;
	/** The one year of the two with an extra payday; left out when neither has one, or both */
	readonly extraPaydayTaxYear?: TaxYear;
}

/** Holds the take-home results of two tax years, and the changes between them. */
interface YearComparison {
	readonly earlier: Result<TakeHome>;
	readonly later: Result<TakeHome>;
	/** Left out when either year gives a message in place of its results */
	readonly changes?: YearChanges;
}

/**
 * Works out take-home pay for the same salary and options in two tax years, each on its own
 * year's figures as if the other did not exist, and the change in each yearly figure, the later
 * year less the earlier. A typed code is checked against each year's bands on its own, so a D
 * code that one year's bands lack fails that year alone (Specification for PAYE Tax Table
 * Routines v24.0, paragraphs 6.4 and 10.1), and Plan 5 takes nothing in a year before its
 * repayments began while it repays in a later one (Education (Student Loans) (Repayment)
 * Regulations 2009, regulation 15(2BA)). One payday date can give one of the two years an extra
 * payday and not the other (CWG2 2026 to 2027, paragraph 1.13), and the changes name that year,
 * whose yearly figures are about one payslip higher. Showing the two years and their changes
 * this way, and naming that year, is the app's own choice.
 * @returns Both years' results, each failing with its own message as `calculateTakeHome` does,
 *   and the changes only when both years work out
 */
export function compareYears(input: YearComparisonInput): YearComparison {
	const { earlierTaxYear, laterTaxYear, ...options } = input;
	const earlier = calculateTakeHome({ ...options, taxYear: earlierTaxYear });
	const later = calculateTakeHome({ ...options, taxYear: laterTaxYear });
	if (!earlier.success || !later.success) {
		return { earlier, later };
	}
	const laterLines = later.data.lines;
	const yearsWithExtraPayday = [earlierTaxYear, laterTaxYear].filter(
		({ startYear }) =>
			findPaydays(options.payFrequency, startYear, options.paydayDate).extraPayday !== undefined
	);
	return {
		earlier,
		later,
		changes: {
			columns: [
				{ period: 'yearly', kind: 'year', taxYearLabel: earlierTaxYear.label },
				{ period: 'yearly', kind: 'year', taxYearLabel: laterTaxYear.label },
				{ period: 'yearly', kind: 'change' }
			],
			// Both years ran on the same options, so they show the same lines in the same order, and
			// each line's first value is its yearly figure, as the yearly column comes first
			lines: earlier.data.lines.map(({ label, valuesPence }, index) => {
				const [earlierPence] = valuesPence;
				const [laterPence] = laterLines[index].valuesPence;
				return {
					label,
					valuesPence: [earlierPence, laterPence, changePence(earlierPence, laterPence)]
				};
			}),
			takeHomeChangePence: changePence(
				earlier.data.year.takeHomePence,
				later.data.year.takeHomePence
			),
			// Only a year with an extra payday beside one without is about one payslip higher
			extraPaydayTaxYear: yearsWithExtraPayday.length === 1 ? yearsWithExtraPayday[0] : undefined
		}
	};
}

/** Puts two different tax years in order, the earlier first. */
export function inYearOrder(first: TaxYear, second: TaxYear): [earlier: TaxYear, later: TaxYear] {
	return first.startYear < second.startYear ? [first, second] : [second, first];
}

function changePence(earlierPence: number, laterPence: number): number {
	return laterPence - earlierPence;
}
