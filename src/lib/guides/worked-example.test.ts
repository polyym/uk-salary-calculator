import { describe, expect, it } from 'vitest';
import { calculateTakeHome } from '#lib/calculators/results.ts';
import { TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE } from '#lib/errors.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { guideFigures, payExampleLines, typedTaxCode, worked } from './worked-example.ts';

const TAX_YEAR = must(TAX_YEARS.find(({ startYear }) => startYear === 2026));

describe('worked', () => {
	it('should hand back the data of a result that succeeded', () => {
		expect(worked({ success: true, data: 42 })).toBe(42);
	});

	it('should throw the message of a result that failed', () => {
		expect(() => worked({ success: false, error: 'No pay.' })).toThrow('No pay.');
	});
});

describe('typedTaxCode', () => {
	it('should read a code as the tax code field does', () => {
		expect(typedTaxCode('k475 m1', TAX_YEAR, false)).toMatchObject({
			kind: 'k',
			codeNumber: 475,
			isCumulative: false,
			label: 'K475 M1'
		});
	});

	it('should throw the field’s message for a code the nation does not take', () => {
		expect(() => typedTaxCode('S1257L', TAX_YEAR, false)).toThrow(
			TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE
		);
	});

	it('should throw for blank text, which the field reads as no code', () => {
		expect(() => typedTaxCode(' ', TAX_YEAR, false)).toThrow('An example needs a tax code.');
	});
});

describe('guideFigures', () => {
	it('should give the figures when every example works out', () => {
		expect(guideFigures(() => ({ taxPence: worked({ success: true, data: 100 }) }))).toEqual({
			success: true,
			data: { taxPence: 100 }
		});
	});

	it('should give the message of an example that does not work out', () => {
		expect(guideFigures(() => worked({ success: false, error: 'No pay.' }))).toEqual({
			success: false,
			error: 'No pay.'
		});
	});
});

describe('payExampleLines', () => {
	it('should give the month and the year from gross pay down to take-home pay', () => {
		const takeHome = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: TAX_YEAR,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false }
			})
		);
		const { payslip, year } = takeHome;
		// Taxable pay, the line after take-home pay in the calculator's table, is left out
		expect(payExampleLines(takeHome)).toEqual([
			{ label: 'Gross pay', monthlyPence: payslip.grossPayPence, yearlyPence: year.grossPayPence },
			{
				label: 'Income tax',
				monthlyPence: payslip.incomeTaxPence,
				yearlyPence: year.incomeTaxPence
			},
			{
				label: 'National Insurance',
				monthlyPence: payslip.nationalInsurancePence,
				yearlyPence: year.nationalInsurancePence
			},
			{
				label: 'Student loan',
				monthlyPence: payslip.studentLoanPence,
				yearlyPence: year.studentLoanPence
			},
			{
				label: 'Take-home pay',
				monthlyPence: payslip.takeHomePence,
				yearlyPence: year.takeHomePence
			}
		]);
	});
});
