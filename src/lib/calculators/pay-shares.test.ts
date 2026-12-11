import type { PayFigures } from '#lib/payroll/payroll.ts';
import type { ResultsLine } from './results.ts';
import { describe, expect, it } from 'vitest';
import { FULL_RATE_BP } from '#lib/constants.ts';
import { mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { grossPayShares } from './pay-shares.ts';
import { calculateTakeHome } from './results.ts';

const NO_PAY: PayFigures = {
	grossPayPence: 0,
	pensionPence: 0,
	incomeTaxPence: 0,
	nationalInsurancePence: 0,
	studentLoanPence: 0,
	postgraduateLoanPence: 0,
	takeHomePence: 0,
	taxablePayPence: 0,
	pensionTaxReliefPence: 0
};

/** Makes the lines of a results table from their labels. The shares never read a line's values. */
function linesLabelled(...labels: string[]): ResultsLine[] {
	return labels.map((label) => ({ label, valuesPence: [] }));
}

describe('grossPayShares', () => {
	it('should give take-home pay, income tax and National Insurance their shares of gross pay', () => {
		// £45,000.00 a year: 79.8268%, 14.4089% and 5.7643%. Rounded down they total 99.9%, and
		// the tenth left over goes to National Insurance, which lost most
		const year: PayFigures = {
			...NO_PAY,
			grossPayPence: 4_500_000,
			incomeTaxPence: 648_400,
			nationalInsurancePence: 259_392,
			takeHomePence: 3_592_208
		};
		const lines = linesLabelled('Gross pay', 'Income tax', 'National Insurance', 'Take-home pay');

		expect(grossPayShares(year, lines)).toEqual([
			{ kind: 'take-home', label: 'Take-home pay', amountPence: 3_592_208, shareBp: 7980 },
			{ kind: 'income-tax', label: 'Income tax', amountPence: 648_400, shareBp: 1440 },
			{
				kind: 'national-insurance',
				label: 'National Insurance',
				amountPence: 259_392,
				shareBp: 580
			}
		]);
	});

	it('should give the earlier part the step left over when two parts lost the same', () => {
		// Thirds of £3.00: 33.3% each rounded down, and one tenth left for the first part
		const year: PayFigures = {
			...NO_PAY,
			grossPayPence: 300,
			incomeTaxPence: 100,
			nationalInsurancePence: 100,
			takeHomePence: 100
		};
		const lines = linesLabelled('Income tax', 'National Insurance', 'Take-home pay');

		expect(grossPayShares(year, lines).map(({ shareBp }) => shareBp)).toEqual([3340, 3330, 3330]);
	});

	it('should leave exact shares as they are', () => {
		const year: PayFigures = {
			...NO_PAY,
			grossPayPence: 1_000_000,
			incomeTaxPence: 250_000,
			takeHomePence: 750_000
		};
		const lines = linesLabelled('Income tax', 'Take-home pay');

		expect(grossPayShares(year, lines).map(({ shareBp }) => shareBp)).toEqual([7500, 2500]);
	});

	it('should list a part whose line shows though it takes nothing, at 0%', () => {
		// Plan 5 ticked in a year before its repayments began
		const year: PayFigures = { ...NO_PAY, grossPayPence: 1_000_000, takeHomePence: 1_000_000 };
		const lines = linesLabelled('Income tax', 'Student loan', 'Take-home pay');

		expect(grossPayShares(year, lines)).toEqual([
			{ kind: 'take-home', label: 'Take-home pay', amountPence: 1_000_000, shareBp: 10_000 },
			{ kind: 'income-tax', label: 'Income tax', amountPence: 0, shareBp: 0 },
			{ kind: 'student-loan', label: 'Student loan', amountPence: 0, shareBp: 0 }
		]);
	});

	it('should leave out a part whose line the table leaves out, as National Insurance on a pension', () => {
		const year: PayFigures = {
			...NO_PAY,
			grossPayPence: 2_000_000,
			incomeTaxPence: 148_600,
			takeHomePence: 1_851_400
		};
		const lines = linesLabelled('Gross pay', 'Income tax', 'Take-home pay', 'Taxable pay');

		expect(grossPayShares(year, lines).map(({ kind }) => kind)).toEqual([
			'take-home',
			'income-tax'
		]);
	});

	it('should give no parts for a year with no gross pay', () => {
		expect(grossPayShares(NO_PAY, linesLabelled('Income tax', 'Take-home pay'))).toEqual([]);
	});

	it('should split a real year with every deduction into parts that add up to its gross pay', () => {
		// Relief at source, so that HMRC's part, which is not taken from pay, would show if it
		// were counted. The newest year, as Plan 5 repays in it
		const takeHome = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 6_000_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEARS[0],
				studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: true },
				pension: {
					type: 'personal-pension',
					relief: 'relief-at-source',
					contribution: { kind: 'percentage', rateBp: 500, base: 'gross-pay' }
				}
			})
		);

		const shares = grossPayShares(takeHome.year, takeHome.lines);

		expect(shares.map(({ kind }) => kind)).toEqual([
			'take-home',
			'income-tax',
			'national-insurance',
			'pension',
			'student-loan',
			'postgraduate-loan'
		]);
		expect(shares.every(({ amountPence }) => amountPence > 0)).toBe(true);
		expect(shares.reduce((sum, { amountPence }) => sum + amountPence, 0)).toBe(
			takeHome.year.grossPayPence
		);
		expect(shares.reduce((sum, { shareBp }) => sum + shareBp, 0)).toBe(FULL_RATE_BP);
	});
});
