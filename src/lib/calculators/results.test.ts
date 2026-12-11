import type { Bonus } from '#lib/payroll/bonus.ts';
import type { PayFigures, PayrollInput } from '#lib/payroll/payroll.ts';
import type { Pension } from '#lib/payroll/pension.ts';
import type { StudentLoans } from '#lib/payroll/student-loans.ts';
import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import { noSuchDCodeMessage } from '#lib/errors.ts';
import { runPayrollYear } from '#lib/payroll/payroll.ts';
import { readTaxCode, type TaxCode } from '#lib/payroll/tax-code.ts';
import { must, mustSucceed, SWEEP_TIMEOUT_MS } from '#lib/testing.ts';
import { calculateTakeHome, layOutYearTotals, summariseYear, type TakeHome } from './results.ts';

// 2026 to 2027's figures for the rest of the UK: GOV.UK's "Rates and thresholds for employers
// 2026 to 2027", "Income Tax rates and allowances for current and previous tax years" for the
// income limit, table 9.2 of HMRC's NI guidance for software developers 2026 to 2027 v1.1
// and Appendix A of the Specification for PAYE Tax Table Routines v24.0, read 1 and 2
// December 2026, sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April
// 2026", and the Pensions Regulator's "Automatic enrolment earnings thresholds" with article 3
// of SI 2021/314, read 4 December 2026. Written out so that these tests do not change when the
// year's data does
const YEAR_2026_TO_2027: TaxYear = {
	startYear: 2026,
	label: '2026 to 2027',
	personalAllowancePence: 1_257_000,
	taperThresholdPence: 10_000_000,
	restOfUkBands: [
		{ upToPence: 3_770_000, rateBp: 2000 },
		{ upToPence: 12_514_000, rateBp: 4000 },
		{ rateBp: 4500 }
	],
	scottishBands: [
		{ upToPence: 396_700, rateBp: 1900 },
		{ upToPence: 1_695_600, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	nationalInsuranceThresholds: {
		weekly: { primaryThresholdPence: 24_200, upperEarningsLimitPence: 96_700 },
		'two-weekly': { primaryThresholdPence: 48_400, upperEarningsLimitPence: 193_400 },
		'four-weekly': { primaryThresholdPence: 96_700, upperEarningsLimitPence: 386_700 },
		monthly: { primaryThresholdPence: 104_800, upperEarningsLimitPence: 418_900 }
	},
	nationalInsuranceMainRateBp: 800,
	nationalInsuranceAdditionalRateBp: 200,
	// The annual upper earnings limit, on GOV.UK's "Rates and thresholds for employers 2026 to
	// 2027", read 4 December 2026
	yearlyUpperEarningsLimitPence: 5_027_000,
	// The annual upper secondary threshold (under 21) on the same page, read 9 December 2026
	yearlyUpperSecondaryThresholdPence: 5_027_000,
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
		{ plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
	],
	postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
	// The yearly figures are those of sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9
	// December 2026
	pensionThresholds: {
		yearly: {
			qualifyingEarningsLowerLimitPence: 624_000,
			earningsTriggerPence: 1_000_000,
			qualifyingEarningsUpperLimitPence: 5_027_000
		},
		weekly: {
			qualifyingEarningsLowerLimitPence: 12_000,
			earningsTriggerPence: 19_200,
			qualifyingEarningsUpperLimitPence: 96_700
		},
		'two-weekly': {
			qualifyingEarningsLowerLimitPence: 24_000,
			earningsTriggerPence: 38_400,
			qualifyingEarningsUpperLimitPence: 193_400
		},
		'four-weekly': {
			qualifyingEarningsLowerLimitPence: 48_000,
			earningsTriggerPence: 76_800,
			qualifyingEarningsUpperLimitPence: 386_700
		},
		monthly: {
			qualifyingEarningsLowerLimitPence: 52_000,
			earningsTriggerPence: 83_300,
			qualifyingEarningsUpperLimitPence: 418_900
		}
	},
	// Section 20(1)(b) and (c) of the Pensions Act 2008, read 9 December 2026
	minimumTotalPensionContributionBp: 800,
	minimumEmployerPensionContributionBp: 300
};

// 2024 to 2025's tax and NI figures equal 2026 to 2027's but for the Scottish starter and basic
// bands, so only those, its dates and its loans differ. Its loans are sections 4.1 and 4.2 of
// HMRC's "Collection of student loans from 6 April 2024", read 4 December 2026, which has no Plan 5
const YEAR_2024_TO_2025: TaxYear = {
	...YEAR_2026_TO_2027,
	startYear: 2024,
	label: '2024 to 2025',
	// Appendix B of the Specification for PAYE Tax Table Routines v24.0, read 11 December 2026
	scottishBands: [
		{ upToPence: 230_600, rateBp: 1900 },
		{ upToPence: 1_399_100, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_499_000, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_729_500, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_139_500, rateBp: 900 }
	]
};

// The same holds for 2025 to 2026. Its loans are sections 4.1 and 4.2 of HMRC's "Collection of
// student loans from 6 April 2025" and the Student Loans Company's "Previous annual repayment
// thresholds", read 4 December 2026, with no Plan 5
const YEAR_2025_TO_2026: TaxYear = {
	...YEAR_2026_TO_2027,
	startYear: 2025,
	label: '2025 to 2026',
	// Appendix B of the Specification for PAYE Tax Table Routines v24.0, read 11 December 2026
	scottishBands: [
		{ upToPence: 282_700, rateBp: 1900 },
		{ upToPence: 1_492_100, rateBp: 2000 },
		{ upToPence: 3_109_200, rateBp: 2100 },
		{ upToPence: 6_243_000, rateBp: 4200 },
		{ upToPence: 12_514_000, rateBp: 4500 },
		{ rateBp: 4800 }
	],
	studentLoanPlans: [
		{ plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
		{ plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
		{ plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
	]
};

// The pensions of the whole payroll rows below, as the form gives them
const AUTOMATIC_ENROLMENT_5_NET_PAY: Pension = {
	type: 'automatic-enrolment',
	relief: 'net-pay',
	contribution: { kind: 'percentage', rateBp: 500, base: 'qualifying-earnings' }
};
const EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE: Pension = {
	type: 'employer-scheme',
	relief: 'relief-at-source',
	contribution: { kind: 'percentage', rateBp: 500, base: 'gross-pay' }
};
const EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE: Pension = {
	...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
	contribution: { kind: 'percentage', rateBp: 1000, base: 'gross-pay' }
};

/** Lists a payslip's or a year's figures in the order of the results' lines, every line's. */
function lineFigures(figures: PayFigures): number[] {
	return [
		figures.grossPayPence,
		figures.pensionPence,
		figures.incomeTaxPence,
		figures.nationalInsurancePence,
		figures.studentLoanPence,
		figures.postgraduateLoanPence,
		figures.takeHomePence,
		figures.taxablePayPence,
		figures.pensionTaxReliefPence
	];
}

/** Reads a line's value in one column of the results, in pence, and fails if it is missing. */
function valueIn(result: TakeHome, label: string, columnIndex: number): number {
	return must(result.lines.find((line) => line.label === label)?.valuesPence[columnIndex]);
}

describe('calculateTakeHome', () => {
	// £36,000 paid monthly on 1257L: each payslip pays £3,000.00 and takes NI of £156.16 and tax of
	// £390.20 in months 1, 4, 8 and 12 and £390.40 in the other eight, so the column shows £390.40.
	// Taxable pay is £3,000.00 less £1,048.26 of free pay, £1,951.74, and the year sums to
	// £4,684.00 of tax, £1,873.92 of NI and £23,420.88 of taxable pay. Take-home is gross pay less
	// tax and NI. The other columns are each yearly figure ÷ 13, 26 or 52, and the daily column ÷
	// 260, each to the nearest penny: £36,000 ÷ 13 = £2,769.2307… gives £2,769.23, and £36,000 ÷
	// 260 = £138.4615… gives £138.46. The four-weekly column is 1p from adding up: £2,769.23 less
	// £360.31 and £144.15 is £2,264.77, against £2,264.78 of take-home. The tax owed for the year
	// is (£36,000 less £12,570) × 20% = £4,686.00 on £23,430 of taxable income, not the payslips'
	// £23,420.88, £2.00 more than they take. Month 2 is the first payslip that takes £390.40, and
	// no payslip comes near half its pay
	it('should lay out a year of £36,000 paid monthly', () => {
		expect(
			calculateTakeHome({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		).toEqual({
			success: true,
			data: {
				taxCode: {
					kind: 'suffix',
					codeNumber: 1257,
					isCumulative: true,
					isWelsh: false,
					label: '1257L'
				},
				columns: [
					{ period: 'yearly', kind: 'year' },
					{ period: 'monthly', kind: 'payslip' },
					{ period: 'four-weekly', kind: 'average' },
					{ period: 'two-weekly', kind: 'average' },
					{ period: 'weekly', kind: 'average' },
					{ period: 'daily', kind: 'average' }
				],
				lines: [
					{
						label: 'Gross pay',
						valuesPence: [3_600_000, 300_000, 276_923, 138_462, 69_231, 13_846]
					},
					{ label: 'Income tax', valuesPence: [468_400, 39_040, 36_031, 18_015, 9008, 1802] },
					{ label: 'National Insurance', valuesPence: [187_392, 15_616, 14_415, 7207, 3604, 721] },
					{
						label: 'Take-home pay',
						valuesPence: [2_944_208, 245_344, 226_478, 113_239, 56_619, 11_324]
					},
					{ label: 'Taxable pay', valuesPence: [2_342_088, 195_174, 180_161, 90_080, 45_040, 9008] }
				],
				payslip: {
					grossPayPence: 300_000,
					pensionPence: 0,
					incomeTaxPence: 39_040,
					nationalInsurancePence: 15_616,
					studentLoanPence: 0,
					postgraduateLoanPence: 0,
					takeHomePence: 245_344,
					taxablePayPence: 195_174,
					pensionTaxReliefPence: 0,
					paydayNumber: 2,
					taxPeriod: 2,
					isTaxHeldBack: false
				},
				yearPayslips: Array.from({ length: 12 }, (element, index) => {
					const incomeTaxPence = [1, 4, 8, 12].includes(index + 1) ? 39_020 : 39_040;
					return {
						grossPayPence: 300_000,
						pensionPence: 0,
						incomeTaxPence,
						nationalInsurancePence: 15_616,
						studentLoanPence: 0,
						postgraduateLoanPence: 0,
						takeHomePence: 300_000 - incomeTaxPence - 15_616,
						taxablePayPence: 195_174,
						pensionTaxReliefPence: 0,
						paydayNumber: index + 1,
						taxPeriod: index + 1,
						isTaxHeldBack: false
					};
				}),
				year: {
					grossPayPence: 3_600_000,
					pensionPence: 0,
					incomeTaxPence: 468_400,
					nationalInsurancePence: 187_392,
					studentLoanPence: 0,
					postgraduateLoanPence: 0,
					takeHomePence: 2_944_208,
					taxablePayPence: 2_342_088,
					pensionTaxReliefPence: 0
				},
				taxHeldBackOn: [],
				automaticEnrolmentNote: 'none',
				hasEarlyBonus: false,
				isScottishOnRestOfUkBands: false,
				taxOwed: {
					personalAllowancePence: 1_257_000,
					taxableIncomePence: 2_343_000,
					bands: [{ rateBp: 2000, taxableIncomePence: 2_343_000, taxPence: 468_600 }],
					taxPence: 468_600
				},
				taxDifferencePence: 200,
				reliefToClaimPence: 0,
				isLoanRefundPossible: false,
				isPlan5BeforeRepayments: false
			}
		});
	});

	// Payslip figures by HMRC's Specification for PAYE Tax Table Routines v24.0 and NI guidance for
	// software developers 2026 to 2027, on 1257L, paid from Monday 6 April 2026 where a payday is
	// given. £30,000 monthly takes £290.40 in eight months and £3,484.00 in the year, and NI of
	// £116.16, against £3,486.00 owed. At £35,000 weekly, two-weekly and four-weekly, 44 of 52
	// weekly payslips take £86.20, 18 of 26 two-weekly ones £172.40 and 8 of 13 four-weekly ones
	// £345.00, while the four-weekly extra payslip takes £344.80. £31,200 weekly takes £71.60 on 48
	// paydays, NI of £28.64 and £3,846.00 owed. £20,002 monthly pays £1,666.83, which less
	// £1,048.26 of free pay leaves £618.57 a month: months 1, 3, 5, 7, 10 and 12 take £123.60 and
	// the other six £123.80, a tie, so month 1's payslip shows. Its NI is (£1,666.83 less £1,048) ×
	// 8% = £49.5064, giving £49.51. The year pays £20,001.96 and takes £1,484.40, against
	// (£20,001.96 less £12,570) × 20% = £1,486.392 owed, £1,486.39. £13,022 weekly pays £250.42,
	// which less £241.92 of free pay a week adds £8.50 a week to taxable pay to date. Cut to whole
	// pounds, odd weeks take £1.60 and even weeks £1.80, a tie of 26 each, so week 1's payslip
	// shows, where week 52's would show £1.80. Its NI is (£250.42 less £242) × 8% = £0.6736, giving
	// £0.67. The year pays £13,021.84 and takes £88.40, against (£13,021.84 less £12,570) × 20% =
	// £90.368 owed, £90.36. £50,291 monthly pays £4,190.92, which less £1,048.26 of free pay leaves
	// £3,142.66, cut to £3,142, just past month 1's basic band limit of £3,141.666… (£37,700 ÷ 12).
	// Month 1 takes £628.46, then months 2, 5, 8 and 11 take £628.87, months 3, 6, 9 and 12 £628.47
	// and months 4, 7 and 10 £628.86: a tie of 4 each, so month 2's payslip shows, though month 3's
	// takes less. Its NI is (£4,189 less £1,048) × 8% = £251.28 plus (£4,190.92 less £4,189) × 2% =
	// £0.0384, giving £251.32. The year pays £50,291.04 and takes £7,544.40, against £37,700 × 20%
	// + (£50,291.04 less £50,270) × 40% = £7,548.416 owed, £7,548.41. £36,000 four-weekly pays
	// £2,769.23, which less £967.68 of free pay leaves £1,801.55: payslips 1, 3, 5, 7, 9 and 12
	// take £360.20 and the other seven £360.40, so the column shows £360.40. The extra payslip, on
	// the week 4 table, takes £360.20, so counting it with the ordinary ones would make a tie of 7
	// each. Each payslip's NI is (£2,769.23 less £967) × 8% = £144.1784, giving £144.18. The year
	// pays £38,769.22 and takes £5,044.20, against (£38,769.22 less £12,570) × 20% = £5,239.844
	// owed, £5,239.84. At £12,570 monthly, free pay covers each £1,047.50, which is also below the
	// £1,048 NI threshold, and the allowance covers the year
	const WORKED_YEARS: readonly {
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		payslipTaxPence: number;
		payslipNationalInsurancePence: number;
		extraPayslipTaxPence?: number;
		taxOwedPence: number;
		taxDifferencePence: number;
	}[] = [
		{
			yearlySalaryPence: 3_000_000,
			payFrequency: 'monthly',
			payslipTaxPence: 29_040,
			payslipNationalInsurancePence: 11_616,
			taxOwedPence: 348_600,
			taxDifferencePence: 200
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			payslipTaxPence: 8620,
			payslipNationalInsurancePence: 3449,
			extraPayslipTaxPence: 8620,
			taxOwedPence: 462_064,
			taxDifferencePence: 5044
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			paydayDate: '2026-04-06',
			payslipTaxPence: 17_240,
			payslipNationalInsurancePence: 6897,
			extraPayslipTaxPence: 17_240,
			taxOwedPence: 475_521,
			taxDifferencePence: 9881
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			payslipTaxPence: 34_500,
			payslipNationalInsurancePence: 13_802,
			extraPayslipTaxPence: 34_480,
			taxOwedPence: 502_446,
			taxDifferencePence: 19_566
		},
		{
			yearlySalaryPence: 3_120_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			payslipTaxPence: 7160,
			payslipNationalInsurancePence: 2864,
			extraPayslipTaxPence: 7160,
			taxOwedPence: 384_600,
			taxDifferencePence: 5040
		},
		{
			yearlySalaryPence: 2_000_200,
			payFrequency: 'monthly',
			payslipTaxPence: 12_360,
			payslipNationalInsurancePence: 4951,
			taxOwedPence: 148_639,
			taxDifferencePence: 199
		},
		{
			yearlySalaryPence: 1_302_200,
			payFrequency: 'weekly',
			payslipTaxPence: 160,
			payslipNationalInsurancePence: 67,
			taxOwedPence: 9036,
			taxDifferencePence: 196
		},
		{
			yearlySalaryPence: 5_029_100,
			payFrequency: 'monthly',
			payslipTaxPence: 62_887,
			payslipNationalInsurancePence: 25_132,
			taxOwedPence: 754_841,
			taxDifferencePence: 401
		},
		{
			yearlySalaryPence: 3_600_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			payslipTaxPence: 36_040,
			payslipNationalInsurancePence: 14_418,
			extraPayslipTaxPence: 36_020,
			taxOwedPence: 523_984,
			taxDifferencePence: 19_564
		},
		{
			yearlySalaryPence: 1_257_000,
			payFrequency: 'monthly',
			payslipTaxPence: 0,
			payslipNationalInsurancePence: 0,
			taxOwedPence: 0,
			taxDifferencePence: 0
		}
	];

	it.for(WORKED_YEARS)(
		'should show the payslip figures worked for $yearlySalaryPence pence a year paid $payFrequency',
		({
			yearlySalaryPence,
			payFrequency,
			paydayDate,
			payslipTaxPence,
			payslipNationalInsurancePence,
			extraPayslipTaxPence
		}) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate
				})
			);
			const payslipColumn = result.columns.findIndex(({ kind }) => kind === 'payslip');
			const extraColumn = result.columns.findIndex(({ kind }) => kind === 'extra-payslip');
			expect({
				payslipTaxPence: valueIn(result, 'Income tax', payslipColumn),
				payslipNationalInsurancePence: valueIn(result, 'National Insurance', payslipColumn),
				extraPayslipTaxPence:
					extraColumn === -1 ? undefined : valueIn(result, 'Income tax', extraColumn)
			}).toEqual({ payslipTaxPence, payslipNationalInsurancePence, extraPayslipTaxPence });
		}
	);

	it.for(WORKED_YEARS)(
		'should give the tax owed and the difference worked for $yearlySalaryPence pence a year paid $payFrequency',
		({ yearlySalaryPence, payFrequency, paydayDate, taxOwedPence, taxDifferencePence }) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate
				})
			);
			expect({
				taxOwedPence: result.taxOwed.taxPence,
				taxDifferencePence: result.taxDifferencePence
			}).toEqual({ taxOwedPence, taxDifferencePence });
		}
	);

	// At £12,570 paid monthly, each £1,047.50 is within £1,048.26 of free pay and below the
	// £1,048 NI threshold, so no column takes tax or NI or shows taxable pay. Gross pay, and
	// so take-home, averages £12,570 ÷ 13 = £966.923… giving £966.92, ÷ 26 = £483.4615…
	// giving £483.46, ÷ 52 = £241.7307… giving £241.73 and ÷ 260 = £48.3461… giving £48.35
	// (worked by hand)
	it('should show no tax, NI or taxable pay in any column at £12,570 paid monthly', () => {
		expect(
			mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 1_257_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027
				})
			).lines
		).toEqual([
			{ label: 'Gross pay', valuesPence: [1_257_000, 104_750, 96_692, 48_346, 24_173, 4835] },
			{ label: 'Income tax', valuesPence: [0, 0, 0, 0, 0, 0] },
			{ label: 'National Insurance', valuesPence: [0, 0, 0, 0, 0, 0] },
			{ label: 'Take-home pay', valuesPence: [1_257_000, 104_750, 96_692, 48_346, 24_173, 4835] },
			{ label: 'Taxable pay', valuesPence: [0, 0, 0, 0, 0, 0] }
		]);
	});

	// Paid from Monday 6 April 2026, weekly, two-weekly and four-weekly pay each have an extra
	// payday on Monday 5 April 2027, week 53, 54 or 56. Weekly pay with no payday given has none
	it.for<{
		cycle: string;
		payFrequency: PayFrequency;
		paydayDate?: string;
		columns: TakeHome['columns'];
	}>([
		{
			cycle: 'weekly pay with no payday given',
			payFrequency: 'weekly',
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'average' },
				{ period: 'weekly', kind: 'payslip' },
				{ period: 'daily', kind: 'average' }
			]
		},
		{
			cycle: 'weekly pay from 6 April 2026',
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'average' },
				{ period: 'weekly', kind: 'payslip' },
				{ period: 'weekly', kind: 'extra-payslip', date: '2027-04-05', taxPeriod: 53 },
				{ period: 'daily', kind: 'average' }
			]
		},
		{
			cycle: 'two-weekly pay from 6 April 2026',
			payFrequency: 'two-weekly',
			paydayDate: '2026-04-06',
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'payslip' },
				{ period: 'two-weekly', kind: 'extra-payslip', date: '2027-04-05', taxPeriod: 54 },
				{ period: 'weekly', kind: 'average' },
				{ period: 'daily', kind: 'average' }
			]
		},
		{
			cycle: 'four-weekly pay from 6 April 2026',
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'payslip' },
				{ period: 'four-weekly', kind: 'extra-payslip', date: '2027-04-05', taxPeriod: 56 },
				{ period: 'two-weekly', kind: 'average' },
				{ period: 'weekly', kind: 'average' },
				{ period: 'daily', kind: 'average' }
			]
		}
	])('should lay out the columns for $cycle', ({ payFrequency, paydayDate, columns }) => {
		expect(
			mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_500_000,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate
				})
			).columns
		).toEqual(columns);
	});

	// £35,000 paid from Monday 6 April 2026 pays £673.08 on 53 weekly paydays, £1,346.15 on 27
	// two-weekly ones or £2,692.31 on 14 four-weekly ones: £35,673.24, £36,346.05 or £37,692.34 in
	// the year. The averages stay ÷ 12, 13, 26 and 52, each to the nearest penny: £35,673.24 ÷ 13 =
	// £2,744.0953… gives £2,744.10, £36,346.05 ÷ 12 = £3,028.8375 gives £3,028.84 and £37,692.34 ÷
	// 26 = £1,449.7053… gives £1,449.71. The daily figure is a week's ÷ 5: on weekly pay the
	// payslip, £134.616 giving £134.62, not £35,673.24 ÷ 260 = £137.2048…; on the others the year ÷
	// 260, £139.7925 giving £139.79 and £144.9705… giving £144.97
	it.for<{ payFrequency: PayFrequency; grossPayPence: number[] }>([
		{
			payFrequency: 'weekly',
			grossPayPence: [3_567_324, 297_277, 274_410, 137_205, 67_308, 67_308, 13_462]
		},
		{
			payFrequency: 'two-weekly',
			grossPayPence: [3_634_605, 302_884, 279_585, 134_615, 134_615, 69_896, 13_979]
		},
		{
			payFrequency: 'four-weekly',
			grossPayPence: [3_769_234, 314_103, 269_231, 269_231, 144_971, 72_485, 14_497]
		}
	])(
		'should average a year of $payFrequency pay with an extra payday over the usual periods',
		({ payFrequency, grossPayPence }) => {
			expect(
				mustSucceed(
					calculateTakeHome({
						yearlySalaryPence: 3_500_000,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate: '2026-04-06'
					})
				).lines[0]
			).toEqual({ label: 'Gross pay', valuesPence: grossPayPence });
		}
	);

	// £35,000 paid weekly: the daily column is the payslip ÷ 5 on every line, the same with or
	// without the extra payday. £673.08 ÷ 5 = £134.616 gives £134.62, £86.20 ÷ 5 = £17.24, £34.49 ÷
	// 5 = £6.898 gives £6.90, £552.39 ÷ 5 = £110.478 gives £110.48 and £431.16 ÷ 5 = £86.232 gives
	// £86.23. The year's tax ÷ 260, £4,484.00 ÷ 260 = £17.2461…, or with the extra payday ÷ 265,
	// £4,570.20 ÷ 265 = £17.2460…, would give £17.25
	it.for<{ when: string; paydayDate?: string }>([
		{ when: 'with no payday given' },
		{ when: 'in a year with an extra payday', paydayDate: '2026-04-06' }
	])('should divide every line of the weekly payslip by 5 $when', ({ paydayDate }) => {
		const { lines } = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate
			})
		);
		expect(lines.map(({ valuesPence }) => valuesPence.at(-1))).toEqual([
			13_462, 1724, 690, 11_048, 8623
		]);
	});

	// Every £100.03 from £0 to £200,000 at each pay frequency, with and without an extra payday,
	// under each set of options below. Gross pay less its deductions is take-home in the year and
	// in each payslip. An average rounds each of its lines by up to half a penny, half up, so with
	// k deductions the k + 2 lines miss by under (k + 2) ÷ 2 pence: four lines (gross pay, tax, NI
	// and take-home) by at most 1p, five or six by at most 2p, and seven, with a pension and both
	// loans, by at most 3p. HMRC's part under relief at source is not taken from pay. A row takes
	// up to about two and a half seconds on a recent desktop computer while the whole suite runs,
	// so it gets 30 seconds, not the default 5
	it.for<{
		name: string;
		deductions: string[];
		maxAverageGapPence: number;
		options: Pick<PayrollInput, 'studentLoans' | 'pension' | 'bonus' | 'overtime'>;
	}>([
		{
			name: 'no option',
			deductions: ['Income tax', 'National Insurance'],
			maxAverageGapPence: 1,
			options: {}
		},
		{
			name: 'both loans',
			deductions: ['Income tax', 'National Insurance', 'Student loan', 'Postgraduate loan'],
			maxAverageGapPence: 2,
			options: { studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true } }
		},
		{
			name: 'a net pay pension',
			deductions: ['Pension', 'Income tax', 'National Insurance'],
			maxAverageGapPence: 2,
			options: { pension: AUTOMATIC_ENROLMENT_5_NET_PAY }
		},
		{
			name: 'a relief at source pension and both loans',
			deductions: [
				'Pension',
				'Income tax',
				'National Insurance',
				'Student loan',
				'Postgraduate loan'
			],
			maxAverageGapPence: 3,
			options: {
				pension: EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true }
			}
		},
		{
			name: 'a £5,000 bonus on payday 1',
			deductions: ['Income tax', 'National Insurance'],
			maxAverageGapPence: 1,
			options: { bonus: { amountPence: 500_000, paydayNumber: 1, isPensionable: false } }
		},
		{
			name: '£100 a month of overtime',
			deductions: ['Income tax', 'National Insurance'],
			maxAverageGapPence: 1,
			options: {
				overtime: {
					kind: 'lump-sum',
					amountPence: 10_000,
					amountPeriod: 'monthly',
					isPensionable: false
				}
			}
		}
	])(
		'should keep each column within $maxAverageGapPence pence of adding up with $name',
		{ timeout: SWEEP_TIMEOUT_MS },
		({ name, deductions, maxAverageGapPence, options }) => {
			const cycles: { payFrequency: PayFrequency; paydayDate?: string }[] = [
				{ payFrequency: 'monthly' },
				{ payFrequency: 'weekly' },
				{ payFrequency: 'weekly', paydayDate: '2026-04-06' },
				{ payFrequency: 'two-weekly' },
				{ payFrequency: 'two-weekly', paydayDate: '2026-04-06' },
				{ payFrequency: 'four-weekly' },
				{ payFrequency: 'four-weekly', paydayDate: '2026-04-06' }
			];
			const failures: string[] = [];
			for (const { payFrequency, paydayDate } of cycles) {
				for (
					let yearlySalaryPence = 0;
					yearlySalaryPence <= 20_000_000;
					yearlySalaryPence += 10_003
				) {
					const result = mustSucceed(
						calculateTakeHome({
							yearlySalaryPence,
							payFrequency,
							taxYear: YEAR_2026_TO_2027,
							paydayDate,
							...options
						})
					);
					const where = `${payFrequency} ${String(paydayDate)} ${name} ${String(yearlySalaryPence)}`;
					for (const [index, { period, kind }] of result.columns.entries()) {
						const gapPence =
							valueIn(result, 'Gross pay', index) -
							deductions.reduce((sum, label) => sum + valueIn(result, label, index), 0) -
							valueIn(result, 'Take-home pay', index);
						if (Math.abs(gapPence) > (kind === 'average' ? maxAverageGapPence : 0)) {
							failures.push(`${where}: ${period} ${kind} is ${String(gapPence)}p out`);
						}
					}
				}
			}
			expect(failures).toEqual([]);
		}
	);

	// Worked by hand, each paid monthly. K2000 at £6,000 a year: every payslip takes £250.00, half
	// its pay, as the limit holds tax back in every month. K100 at £668 a year is £55.67 a month,
	// and with £84.09 of additional pay £139.76 of taxable pay. Month 1 takes £139 × 20% = £27.80,
	// under the limit of half of £55.67, £27.83; months 2 to 12 each have more than £27.83 due, as
	// the tax held back carries forward, and take £27.83
	it.for<{ row: string; text: string; yearlySalaryPence: number; taxHeldBackOn: number[] }>([
		{
			row: 'every month on K2000 at £6,000',
			text: 'K2000',
			yearlySalaryPence: 600_000,
			taxHeldBackOn: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
		},
		{
			row: 'months 2 to 12 on K100 at £668',
			text: 'K100',
			yearlySalaryPence: 66_800,
			taxHeldBackOn: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]
		}
	])('should name the held-back months, $row', ({ text, yearlySalaryPence, taxHeldBackOn }) => {
		const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
		expect(
			mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			).taxHeldBackOn
		).toEqual(taxHeldBackOn);
	});

	// Worked by hand, each paid monthly. K2000 at £6,000 takes £250.00 a month, £3,000.00 in the
	// year. The year's pay is within the allowance, so nothing is owed and all of it is overpaid.
	// BR on £20,000 takes £4,000.00, and the year owes (£20,000.04 less £12,570) × 20% =
	// £1,486.008, down to £1,486.00, so £2,514.00 is overpaid
	it.for<{
		text: string;
		yearlySalaryPence: number;
		taxOwedPence: number;
		taxDifferencePence: number;
	}>([
		{ text: 'K2000', yearlySalaryPence: 600_000, taxOwedPence: 0, taxDifferencePence: -300_000 },
		{
			text: 'BR',
			yearlySalaryPence: 2_000_000,
			taxOwedPence: 148_600,
			taxDifferencePence: -251_400
		}
	])(
		'should give the tax owed and the overpayment on $text at $yearlySalaryPence pence a year',
		({ text, yearlySalaryPence, taxOwedPence, taxDifferencePence }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			);
			expect({
				taxOwedPence: result.taxOwed.taxPence,
				taxDifferencePence: result.taxDifferencePence
			}).toEqual({ taxOwedPence, taxDifferencePence });
		}
	);

	// The payroll's message comes through in place of the results. D2 is written out, since
	// readTaxCode turns it away for the year
	it('should give the message and no results for D2', () => {
		const taxCode: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 3,
			isCumulative: true,
			isWelsh: false,
			label: 'D2'
		};
		const takeHomeResult = calculateTakeHome({
			yearlySalaryPence: 3_000_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2026_TO_2027,
			taxCode
		});
		expect(takeHomeResult).toEqual({ success: false, error: noSuchDCodeMessage(2, false) });
	});

	// Worked by hand. Net pay of 5% on £35,000 paid monthly: net income £33,562.08 owes £4,198.41,
	// £2.01 more than the payslips' £4,196.40. Relief at source of 5% on the same pay: net income
	// stays £35,000.04 and owes £4,486.00, £2.00 more than £4,484.00, and all of it is at 20%, so
	// nothing to claim. Relief at source of 10% of £110,000 paid monthly: £31,432.01 owed and
	// £2,200.01 to claim. A personal pension of £1,000.00 a month on £60,270 paid monthly in 2024
	// to 2025: £11,540.00 owed and £2,000.00 to claim, as GOV.UK gives. Relief at source leaves pay
	// for tax whole, so the payslips' differences are worked on 1257L, with £12,579.12 of free pay
	// to date at month 12 and no tax held back. At £110,000: £110,000.04 less £12,579.12 is
	// £97,420.92, cut to £97,420, so £7,540.00 + £59,720 × 40% = £31,428.00, £4.01 less than owed.
	// At £60,270: £60,270.00 less £12,579.12 is £47,690.88, cut to £47,690, so £7,540.00 + £9,990 ×
	// 40% = £11,536.00, £4.00 less than owed
	it.for<{
		row: string;
		yearlySalaryPence: number;
		taxYear: TaxYear;
		pension: Pension;
		taxOwedPence: number;
		taxDifferencePence: number;
		reliefToClaimPence: number;
	}>([
		{
			row: 'a 5% pension by net pay on £35,000',
			yearlySalaryPence: 3_500_000,
			taxYear: YEAR_2026_TO_2027,
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			taxOwedPence: 419_841,
			taxDifferencePence: 201,
			reliefToClaimPence: 0
		},
		{
			row: 'a 5% pension by relief at source on £35,000',
			yearlySalaryPence: 3_500_000,
			taxYear: YEAR_2026_TO_2027,
			pension: { ...AUTOMATIC_ENROLMENT_5_NET_PAY, relief: 'relief-at-source' },
			taxOwedPence: 448_600,
			taxDifferencePence: 200,
			reliefToClaimPence: 0
		},
		{
			row: 'a 10% pension by relief at source on £110,000',
			yearlySalaryPence: 11_000_000,
			taxYear: YEAR_2026_TO_2027,
			pension: {
				...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
				contribution: { kind: 'percentage', rateBp: 1000, base: 'gross-pay' }
			},
			taxOwedPence: 3_143_201,
			taxDifferencePence: 401,
			reliefToClaimPence: 220_001
		},
		{
			row: 'a personal pension of £1,000 a month on £60,270',
			yearlySalaryPence: 6_027_000,
			taxYear: YEAR_2024_TO_2025,
			pension: {
				type: 'personal-pension',
				relief: 'relief-at-source',
				contribution: { kind: 'fixed', amountPence: 100_000, amountPeriod: 'monthly' }
			},
			taxOwedPence: 1_154_000,
			taxDifferencePence: 400,
			reliefToClaimPence: 200_000
		}
	])(
		'should owe $taxOwedPence pence and claim $reliefToClaimPence pence with $row',
		({
			yearlySalaryPence,
			taxYear,
			pension,
			taxOwedPence,
			taxDifferencePence,
			reliefToClaimPence
		}) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear,
					pension
				})
			);
			expect({
				taxOwedPence: result.taxOwed.taxPence,
				taxDifferencePence: result.taxDifferencePence,
				reliefToClaimPence: result.reliefToClaimPence
			}).toEqual({ taxOwedPence, taxDifferencePence, reliefToClaimPence });
		}
	);

	// A Scottish taxpayer, worked by hand on the Scottish bands of Appendix B of HMRC's
	// Specification for PAYE Tax Table Routines v24.0, read 11 December 2026, paid monthly on the
	// built S1257L. £36,000 has £23,430 of taxable income: £3,351.53 to the top of the basic band
	// and £6,474 at 21%, £1,359.54, so £4,711.07 owed in rows at 19%, 20% and 21%, £2.10 more
	// than the payslips' £4,708.97, which cut £23,420.88 to £23,420. Relief at source of 10%
	// leaves that tax as it is, and the £3,600 of contributions is within the £6,474 taxed at
	// 21%, so 1% of it, £36.00, is to claim (Finance Act 2004, section 192(4A)). £60,000 has
	// £47,430: £6,320.09 and £16,338 at 42%, £6,861.96, so £13,182.05, £4.20 more than the
	// payslips' £6,320.09 + £16,328 × 42% = £13,177.85, and its £6,000 is within the £16,338
	// taxed at 42%, so 22% of it, £1,320.00. £15,000 has £2,430, all at the starter rate, £461.70
	// against the payslips' £2,420 × 19% = £459.80, and nothing to claim or to pay back
	it.for<{
		row: string;
		yearlySalaryPence: number;
		pension?: Pension;
		rateBps: number[];
		taxOwedPence: number;
		taxDifferencePence: number;
		reliefToClaimPence: number;
	}>([
		{
			row: 'no pension on £36,000',
			yearlySalaryPence: 3_600_000,
			rateBps: [1900, 2000, 2100],
			taxOwedPence: 471_107,
			taxDifferencePence: 210,
			reliefToClaimPence: 0
		},
		{
			row: 'a 10% pension by relief at source on £36,000',
			yearlySalaryPence: 3_600_000,
			pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
			rateBps: [1900, 2000, 2100],
			taxOwedPence: 471_107,
			taxDifferencePence: 210,
			reliefToClaimPence: 3600
		},
		{
			row: 'a 10% pension by relief at source on £60,000',
			yearlySalaryPence: 6_000_000,
			pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
			rateBps: [1900, 2000, 2100, 4200],
			taxOwedPence: 1_318_205,
			taxDifferencePence: 420,
			reliefToClaimPence: 132_000
		},
		{
			row: 'a 10% pension by relief at source on £15,000',
			yearlySalaryPence: 1_500_000,
			pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
			rateBps: [1900],
			taxOwedPence: 46_170,
			taxDifferencePence: 190,
			reliefToClaimPence: 0
		}
	])(
		'should owe $taxOwedPence pence and claim $reliefToClaimPence pence in Scotland with $row',
		({
			yearlySalaryPence,
			pension,
			rateBps,
			taxOwedPence,
			taxDifferencePence,
			reliefToClaimPence
		}) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension,
					isScottish: true
				})
			);
			expect({
				taxCodeLabel: result.taxCode.label,
				rateBps: result.taxOwed.bands.map(({ rateBp }) => rateBp),
				taxOwedPence: result.taxOwed.taxPence,
				taxDifferencePence: result.taxDifferencePence,
				reliefToClaimPence: result.reliefToClaimPence
			}).toEqual({
				taxCodeLabel: 'S1257L',
				rateBps,
				taxOwedPence,
				taxDifferencePence,
				reliefToClaimPence
			});
		}
	);

	// A Scottish taxpayer on the emergency code 1257L M1, £36,000 paid monthly. The code has no
	// S, so the payslips use the rest-of-UK bands: £3,000.00 less free pay of £1,048.26 leaves
	// £1,951.74, and £1,951 × 20% = £390.20 a month, £4,682.40 a year. The tax owed for the year
	// is on the Scottish bands, on taxable income of £36,000 less £12,570 = £23,430: £3,967 × 19%
	// = £753.73, £12,989 × 20% = £2,597.80 and £6,474 × 21% = £1,359.54, £4,711.07 in all, which
	// is £28.67 more than the payslips take
	it('should set rest-of-UK payslips against Scottish tax owed on the emergency code', () => {
		const taxCode = must(mustSucceed(readTaxCode('1257L M1', [YEAR_2026_TO_2027], true)));
		const result = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode,
				isScottish: true
			})
		);
		expect(result.payslip.incomeTaxPence).toBe(39_020);
		expect(result.year.incomeTaxPence).toBe(468_240);
		expect(result.taxOwed.bands).toEqual([
			{ rateBp: 1900, taxableIncomePence: 396_700, taxPence: 75_373 },
			{ rateBp: 2000, taxableIncomePence: 1_298_900, taxPence: 259_780 },
			{ rateBp: 2100, taxableIncomePence: 647_400, taxPence: 135_954 }
		]);
		expect(result.taxOwed.taxPence).toBe(471_107);
		expect(result.taxDifferencePence).toBe(2867);
		expect(result.isScottishOnRestOfUkBands).toBe(true);
	});

	// Payslips on a code with an S, and on NT, which takes no tax on any band, are not marked
	it.for<{ text: string }>([{ text: 'S1257L M1' }, { text: 'NT' }])(
		'should not mark $text as on the rest-of-UK bands for a Scottish taxpayer',
		({ text }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], true)));
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_600_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode,
					isScottish: true
				})
			);
			expect(result.isScottishOnRestOfUkBands).toBe(false);
		}
	);

	// Worked by hand, paid monthly at 5% of qualifying earnings: £9,996 is £833.00 a month, not
	// more than the £833 trigger; £10,000 is £833.33, which is; £6,240 is £520.00, not more than
	// the £520 lower limit either. The note is for the automatic enrolment type only, so an
	// employer scheme on the same pay shows none
	it.for<{ row: string; yearlySalaryPence: number; pension: Pension; note: string }>([
		{
			row: '£9,996',
			yearlySalaryPence: 999_600,
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			note: 'below-earnings-trigger'
		},
		{
			row: '£10,000',
			yearlySalaryPence: 1_000_000,
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			note: 'none'
		},
		{
			row: '£6,240',
			yearlySalaryPence: 624_000,
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			note: 'below-lower-limit'
		},
		{
			row: '£6,240 on an employer scheme',
			yearlySalaryPence: 624_000,
			pension: {
				...AUTOMATIC_ENROLMENT_5_NET_PAY,
				type: 'employer-scheme'
			},
			note: 'none'
		}
	])(
		'should give the automatic enrolment note $note at $row',
		({ yearlySalaryPence, pension, note }) => {
			expect(
				mustSucceed(
					calculateTakeHome({
						yearlySalaryPence,
						payFrequency: 'monthly',
						taxYear: YEAR_2026_TO_2027,
						pension
					})
				).automaticEnrolmentNote
			).toBe(note);
		}
	);

	// Each loan's line comes after National Insurance and shows only when one of its boxes is
	// ticked, the student loan's for any plan and the postgraduate loan's for its own box; the
	// other five lines always show. The pension's line comes straight after gross pay whenever one
	// is chosen, and under relief at source HMRC's part comes last, after taxable pay
	it.for<{ ticked: string; studentLoans?: StudentLoans; pension?: Pension; labels: string[] }>([
		{
			ticked: 'no loan',
			labels: ['Gross pay', 'Income tax', 'National Insurance', 'Take-home pay', 'Taxable pay']
		},
		{
			ticked: 'Plan 2',
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			labels: [
				'Gross pay',
				'Income tax',
				'National Insurance',
				'Student loan',
				'Take-home pay',
				'Taxable pay'
			]
		},
		{
			ticked: 'the postgraduate loan',
			studentLoans: { plans: [], hasPostgraduateLoan: true },
			labels: [
				'Gross pay',
				'Income tax',
				'National Insurance',
				'Postgraduate loan',
				'Take-home pay',
				'Taxable pay'
			]
		},
		{
			ticked: 'Plans 1 and 4 and the postgraduate loan',
			studentLoans: { plans: ['plan-1', 'plan-4'], hasPostgraduateLoan: true },
			labels: [
				'Gross pay',
				'Income tax',
				'National Insurance',
				'Student loan',
				'Postgraduate loan',
				'Take-home pay',
				'Taxable pay'
			]
		},
		{
			ticked: 'a net pay pension',
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			labels: [
				'Gross pay',
				'Pension',
				'Income tax',
				'National Insurance',
				'Take-home pay',
				'Taxable pay'
			]
		},
		{
			ticked: 'a relief at source pension and both loans',
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
			pension: EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
			labels: [
				'Gross pay',
				'Pension',
				'Income tax',
				'National Insurance',
				'Student loan',
				'Postgraduate loan',
				'Take-home pay',
				'Taxable pay',
				'Tax relief added to your pension'
			]
		}
	])('should show the lines for $ticked', ({ studentLoans, pension, labels }) => {
		const { lines } = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans,
				pension
			})
		);
		expect(lines.map(({ label }) => label)).toEqual(labels);
	});

	// £35,000 paid monthly on Plan 2 repays £42.00 a payslip and £504.00 in the year. The other
	// columns are averages, each to the nearest penny: £504.00 ÷ 13 = £38.7692 gives £38.77, ÷ 26 =
	// £19.3846 gives £19.38, ÷ 52 = £9.6923 gives £9.69 and ÷ 260 = £1.9385 gives £1.94
	it('should show the student loan as a payslip in its own column and averages in the rest', () => {
		const result = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false }
			})
		);
		expect(result.lines.find(({ label }) => label === 'Student loan')?.valuesPence).toEqual([
			50_400, 4200, 3877, 1938, 969, 194
		]);
	});

	// £35,000 paid monthly, automatic enrolment at 5% by relief at source. The payslip pays £95.86
	// and HMRC adds £23.97; the year's £1,150.32 and £287.64 are shown in the other columns as
	// averages, each to the nearest penny: £1,150.32 ÷ 13 = £88.486 gives £88.49, ÷ 26 = £44.243
	// gives £44.24, ÷ 52 = £22.1215 gives £22.12 and ÷ 260 = £4.4243 gives £4.42; £287.64 ÷ 13 =
	// £22.126 gives £22.13, ÷ 26 = £11.063 gives £11.06, ÷ 52 = £5.5315 gives £5.53 and ÷ 260 =
	// £1.1063 gives £1.11
	it('should show the pension lines as a payslip in its own column and averages in the rest', () => {
		const { lines } = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: { ...AUTOMATIC_ENROLMENT_5_NET_PAY, relief: 'relief-at-source' }
			})
		);
		expect({
			pension: lines.find(({ label }) => label === 'Pension')?.valuesPence,
			taxRelief: lines.find(({ label }) => label === 'Tax relief added to your pension')
				?.valuesPence
		}).toEqual({
			pension: [115_032, 9586, 8849, 4424, 2212, 442],
			taxRelief: [28_764, 2397, 2213, 1106, 553, 111]
		});
	});

	// On £35,000 paid monthly, £2,916.67 a payslip. Plan 5 alone in 2024 to 2025 repays nothing,
	// and its line shows £0.00 with the note that Plan 5 repayments began on 6 April 2026. With
	// Plan 2 in 2025 to 2026 the note shows and Plan 2 repays (£2,916.67 less £2,372.50) × 9% =
	// £48.9753, so £48.00 a month and £576.00 a year. In 2026 to 2027 Plan 5 repays (£2,916.67 less
	// £2,083.33) × 9% = £75.0006, so £75.00 a month and £900.00 a year, and needs no note. The
	// other columns are averages, each to the nearest penny: £576.00 ÷ 13 = £44.3077 gives £44.31,
	// ÷ 26 = £22.1538 gives £22.15, ÷ 52 = £11.0769 gives £11.08 and ÷ 260 = £2.2154 gives £2.22;
	// £900.00 ÷ 13 = £69.2308 gives £69.23, ÷ 26 = £34.6154 gives £34.62, ÷ 52 = £17.3077 gives
	// £17.31 and ÷ 260 = £3.4615 gives £3.46
	const PLAN_5_YEARS: readonly {
		ticked: string;
		taxYear: TaxYear;
		plans: StudentLoans['plans'];
		studentLoanPence: number[];
		isPlan5BeforeRepayments: boolean;
	}[] = [
		{
			ticked: 'Plan 5',
			taxYear: YEAR_2024_TO_2025,
			plans: ['plan-5'],
			studentLoanPence: [0, 0, 0, 0, 0, 0],
			isPlan5BeforeRepayments: true
		},
		{
			ticked: 'Plans 2 and 5',
			taxYear: YEAR_2025_TO_2026,
			plans: ['plan-2', 'plan-5'],
			studentLoanPence: [57_600, 4800, 4431, 2215, 1108, 222],
			isPlan5BeforeRepayments: true
		},
		{
			ticked: 'Plan 5',
			taxYear: YEAR_2026_TO_2027,
			plans: ['plan-5'],
			studentLoanPence: [90_000, 7500, 6923, 3462, 1731, 346],
			isPlan5BeforeRepayments: false
		}
	];

	it.for(PLAN_5_YEARS)(
		'should show the student loan line for $ticked in $taxYear.label',
		({ taxYear, plans, studentLoanPence }) => {
			const { lines } = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_500_000,
					payFrequency: 'monthly',
					taxYear,
					studentLoans: { plans, hasPostgraduateLoan: false }
				})
			);
			expect(lines.find(({ label }) => label === 'Student loan')?.valuesPence).toEqual(
				studentLoanPence
			);
		}
	);

	it.for(PLAN_5_YEARS)(
		'should give the Plan 5 note as $isPlan5BeforeRepayments for $ticked in $taxYear.label',
		({ taxYear, plans, isPlan5BeforeRepayments }) => {
			expect(
				mustSucceed(
					calculateTakeHome({
						yearlySalaryPence: 3_500_000,
						payFrequency: 'monthly',
						taxYear,
						studentLoans: { plans, hasPostgraduateLoan: false }
					})
				).isPlan5BeforeRepayments
			).toBe(isPlan5BeforeRepayments);
		}
	);

	// The bonus payslip has its own column straight after the payslip most paydays show, then the
	// extra payslip, unless the bonus is paid with it, when the bonus column takes the extra
	// payday's date. With £35,000 paid weekly from Monday 6 April 2026 with £5,000 on week 52, the
	// last ordinary payday, and the extra payday on Monday 5 April 2027, week 53. Two-weekly payday
	// 6 is week 12 (CWG2 2026 to 2027 paragraph 1.7), and two-weekly pay from the same Monday has
	// its extra payday, payday 27, on the same date, week 54 (paragraph 1.13)
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		bonus: Bonus;
		columns: TakeHome['columns'];
	}>([
		{
			row: 'a bonus on two-weekly payday 6',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			bonus: { amountPence: 500_000, paydayNumber: 6, isPensionable: false },
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'payslip' },
				{ period: 'two-weekly', kind: 'bonus-payslip', paydayNumber: 6, taxPeriod: 12 },
				{ period: 'weekly', kind: 'average' },
				{ period: 'daily', kind: 'average' }
			]
		},
		{
			row: 'a bonus on week 52 with an extra payday',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 500_000, paydayNumber: 52, isPensionable: false },
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'average' },
				{ period: 'weekly', kind: 'payslip' },
				{ period: 'weekly', kind: 'bonus-payslip', paydayNumber: 52, taxPeriod: 52 },
				{ period: 'weekly', kind: 'extra-payslip', date: '2027-04-05', taxPeriod: 53 },
				{ period: 'daily', kind: 'average' }
			]
		},
		{
			row: 'a bonus on the two-weekly extra payday',
			yearlySalaryPence: 3_000_000,
			payFrequency: 'two-weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 300_000, paydayNumber: 27, isPensionable: false },
			columns: [
				{ period: 'yearly', kind: 'year' },
				{ period: 'monthly', kind: 'average' },
				{ period: 'four-weekly', kind: 'average' },
				{ period: 'two-weekly', kind: 'payslip' },
				{
					period: 'two-weekly',
					kind: 'bonus-payslip',
					date: '2027-04-05',
					paydayNumber: 27,
					taxPeriod: 54
				},
				{ period: 'weekly', kind: 'average' },
				{ period: 'daily', kind: 'average' }
			]
		}
	])(
		'should lay out the columns for $row',
		({ yearlySalaryPence, payFrequency, paydayDate, bonus, columns }) => {
			expect(
				mustSucceed(
					calculateTakeHome({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate,
						bonus
					})
				).columns
			).toEqual(columns);
		}
	);

	// Worked by hand: the bonus column shows the bonus payslip, and the extra payslip keeps its own
	// column beside it. £36,000 paid monthly with £6,000 on month 12: month 12 pays £9,000.00 and
	// takes £1,590.20 of tax and £347.50 of NI, leaving £7,062.30, with taxable pay of £9,000.00
	// less £1,048.26 of free pay, £7,951.74. £35,000 paid weekly from Monday 6 April 2026 with
	// £5,000 on week 52: week 52 pays £5,673.08 and takes £1,086.20 of tax and £152.12 of NI,
	// leaving £4,434.76, with taxable pay of £5,673.08 − £241.92 = £5,431.16. Its extra payday pays
	// £673.08 and takes £86.20 of tax and (£673.08 − £242) × 8% = £34.4864, so £34.49, of NI,
	// leaving £552.39, with taxable pay of £431.16. The lines are gross pay, income tax, NI,
	// take-home pay and taxable pay
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		bonus: Bonus;
		kind: TakeHome['columns'][number]['kind'];
		valuesPence: number[];
	}>([
		{
			row: 'the bonus payday on month 12',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 600_000, paydayNumber: 12, isPensionable: false },
			kind: 'bonus-payslip',
			valuesPence: [900_000, 159_020, 34_750, 706_230, 795_174]
		},
		{
			row: 'the bonus payday on week 52',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 500_000, paydayNumber: 52, isPensionable: false },
			kind: 'bonus-payslip',
			valuesPence: [567_308, 108_620, 15_212, 443_476, 543_116]
		},
		{
			row: 'the extra payday beside the bonus payday',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 500_000, paydayNumber: 52, isPensionable: false },
			kind: 'extra-payslip',
			valuesPence: [67_308, 8620, 3449, 55_239, 43_116]
		}
	])(
		'should fill its column for $row',
		({ yearlySalaryPence, payFrequency, paydayDate, bonus, kind, valuesPence }) => {
			const { columns, lines } = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate,
					bonus
				})
			);
			const index = columns.findIndex((column) => column.kind === kind);
			expect(lines.map((line) => line.valuesPence[index])).toEqual(valuesPence);
		}
	);

	// Worked by hand: the payslip column shows the payslip most ordinary paydays show, the earliest
	// on a tie. On £36,000 paid monthly with £6,000 on month 12, months 1, 4 and 8 take £390.20 and
	// months 2, 3, 5, 6, 7, 9, 10 and 11 £390.40, so month 2 shows. With the bonus on month 1
	// instead, months 2, 3 and 5 take £152.47 and months 7, 9, 10 and 11 £390.40, four paydays
	// against three, so month 7 shows though it comes later. The bonus payslip pays more than any
	// other and so ties with none; leaving it out of the count changes the column only when no two
	// other payslips match, which neither row reaches
	it.for<{ paydayNumber: number; taxPeriod: number; incomeTaxPence: number }>([
		{ paydayNumber: 12, taxPeriod: 2, incomeTaxPence: 39_040 },
		{ paydayNumber: 1, taxPeriod: 7, incomeTaxPence: 39_040 }
	])(
		'should show month $taxPeriod as the payslip with a bonus on payday $paydayNumber',
		({ paydayNumber, taxPeriod, incomeTaxPence }) => {
			const { payslip } = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_600_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: 600_000, paydayNumber, isPensionable: false }
				})
			);
			expect({ taxPeriod: payslip.taxPeriod, incomeTaxPence: payslip.incomeTaxPence }).toEqual({
				taxPeriod,
				incomeTaxPence
			});
		}
	);

	// The early bonus note shows for a bonus before the last ordinary payday, month 11 being the
	// last such month, under a cumulative code that taxes pay on bands: as with a bonus on month 1,
	// where months 2 to 6 take less, and on K100, whose taxable pay, the pay with additional pay
	// added, is taxed to date on the same bands. It does not show for the bonus on the last
	// ordinary payday, on the extra payday, which is taxed alone, on BR and D0, which tax every
	// pound at 20% or 40% and have no bands to catch up, on NT, which takes no tax, or on 1257L M1,
	// which taxes every payday alone
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		taxCodeText?: string;
		paydayNumber: number;
		hasEarlyBonus: boolean;
	}>([
		{
			row: 'on month 1',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			paydayNumber: 1,
			hasEarlyBonus: true
		},
		{
			row: 'on month 11',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			paydayNumber: 11,
			hasEarlyBonus: true
		},
		{
			row: 'on month 12',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			paydayNumber: 12,
			hasEarlyBonus: false
		},
		{
			row: 'on month 1 on K100',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxCodeText: 'K100',
			paydayNumber: 1,
			hasEarlyBonus: true
		},
		{
			row: 'on the extra payday',
			yearlySalaryPence: 520_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			paydayNumber: 53,
			hasEarlyBonus: false
		},
		{
			row: 'on month 1 on BR',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxCodeText: 'BR',
			paydayNumber: 1,
			hasEarlyBonus: false
		},
		{
			row: 'on month 1 on D0',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxCodeText: 'D0',
			paydayNumber: 1,
			hasEarlyBonus: false
		},
		{
			row: 'on month 1 on NT',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxCodeText: 'NT',
			paydayNumber: 1,
			hasEarlyBonus: false
		},
		{
			row: 'on month 1 on 1257L M1',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxCodeText: '1257L M1',
			paydayNumber: 1,
			hasEarlyBonus: false
		}
	])(
		'should give the early bonus note as $hasEarlyBonus for a bonus $row',
		({ yearlySalaryPence, payFrequency, paydayDate, taxCodeText, paydayNumber, hasEarlyBonus }) => {
			const taxCode =
				taxCodeText === undefined
					? undefined
					: must(mustSucceed(readTaxCode(taxCodeText, [YEAR_2026_TO_2027], false)));
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate,
					taxCode,
					bonus: { amountPence: 600_000, paydayNumber, isPensionable: false }
				})
			);
			expect(result.hasEarlyBonus).toBe(hasEarlyBonus);
		}
	);

	// Worked by hand: the tax owed for the year less the payslips' tax. £36,000 paid monthly with
	// £6,000 on month 12 owes £5,886.00 against £5,884.00 taken. £5,200 paid weekly with the bonus
	// on the extra payday owes £1.96 with £0.00 taken at £7,279.84, and £1.97 against £2,946.32 at
	// a penny more, £2,944.35 overpaid. £35,000 paid weekly with £5,000 on week 52 owes £5,620.64
	// against £5,570.20. £15.60 paid weekly with £130,000 on week 52 owes £44,710.02 against
	// £44,709.75
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		bonus: Bonus;
		taxOwedPence: number;
		taxDifferencePence: number;
	}>([
		{
			row: '£6,000 on month 12 of £36,000',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 600_000, paydayNumber: 12, isPensionable: false },
			taxOwedPence: 588_600,
			taxDifferencePence: 200
		},
		{
			row: '£7,279.84 on the extra payday of £5,200',
			yearlySalaryPence: 520_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 727_984, paydayNumber: 53, isPensionable: false },
			taxOwedPence: 196,
			taxDifferencePence: 196
		},
		{
			row: '£7,279.85 on the extra payday of £5,200',
			yearlySalaryPence: 520_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 727_985, paydayNumber: 53, isPensionable: false },
			taxOwedPence: 197,
			taxDifferencePence: -294_435
		},
		{
			row: '£5,000 on week 52 of £35,000',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			bonus: { amountPence: 500_000, paydayNumber: 52, isPensionable: false },
			taxOwedPence: 562_064,
			taxDifferencePence: 5044
		},
		{
			row: '£130,000 on week 52 of £15.60',
			yearlySalaryPence: 1560,
			payFrequency: 'weekly',
			bonus: { amountPence: 13_000_000, paydayNumber: 52, isPensionable: false },
			taxOwedPence: 4_471_002,
			taxDifferencePence: 27
		}
	])(
		'should give the tax owed and the difference with a bonus of $row',
		({ yearlySalaryPence, payFrequency, paydayDate, bonus, taxOwedPence, taxDifferencePence }) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate,
					bonus
				})
			);
			expect({
				taxOwedPence: result.taxOwed.taxPence,
				taxDifferencePence: result.taxDifferencePence
			}).toEqual({ taxOwedPence, taxDifferencePence });
		}
	);

	// Worked by hand: £35,000 paid weekly from Monday 6 April 2026 with £100 a week of overtime as
	// a set amount owes £5,680.64 for the year against £5,630.20 taken, £50.44 underpaid
	it('should give the tax owed and the difference with overtime', () => {
		const result = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				overtime: {
					kind: 'lump-sum',
					amountPence: 10_000,
					amountPeriod: 'weekly',
					isPensionable: false
				}
			})
		);
		expect({
			taxOwedPence: result.taxOwed.taxPence,
			taxDifferencePence: result.taxDifferencePence
		}).toEqual({ taxOwedPence: 568_064, taxDifferencePence: 5044 });
	});

	// Worked by hand: £90,000 paid monthly with a £15,000 bonus on month 12 and 5% of gross pay, as
	// in payroll.test.ts. The year's contributions are £4,500.00 with the bonus not pensionable and
	// £5,250.00 with it pensionable, so adjusted net income is £100,500.00, an allowance of
	// £12,320, or £99,750.00, the full £12,570. Under net pay and salary sacrifice net income is
	// the same: £100,500 − £12,320 = £88,180 is taxable, £7,540 + £50,480 × 40% = £27,732.00, or
	// £99,750 − £12,570 = £87,180, £7,540 + £49,480 × 40% = £27,332.00. Relief at source leaves net
	// income at £105,000.00. Not pensionable, £92,680 is taxable, £7,540 + £54,980 × 40% =
	// £29,532.00, and with the basic band raised by £4,500 to £42,200, £8,440 + £50,480 × 40% =
	// £28,632.00, so £900.00 to claim. Pensionable, £92,430 is taxable, £7,540 + £54,730 × 40% =
	// £29,432.00, and with the band raised by £5,250 to £42,950, £8,590 + £49,480 × 40% =
	// £28,382.00, so £1,050.00 to claim
	it.for<{
		row: string;
		pension: Pension;
		isPensionable: boolean;
		taxOwedPence: number;
		reliefToClaimPence: number;
	}>([
		{
			row: 'net pay, bonus not pensionable',
			pension: { ...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE, relief: 'net-pay' },
			isPensionable: false,
			taxOwedPence: 2_773_200,
			reliefToClaimPence: 0
		},
		{
			row: 'net pay, bonus pensionable',
			pension: { ...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE, relief: 'net-pay' },
			isPensionable: true,
			taxOwedPence: 2_733_200,
			reliefToClaimPence: 0
		},
		{
			row: 'relief at source, bonus not pensionable',
			pension: EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
			isPensionable: false,
			taxOwedPence: 2_953_200,
			reliefToClaimPence: 90_000
		},
		{
			row: 'relief at source, bonus pensionable',
			pension: EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
			isPensionable: true,
			taxOwedPence: 2_943_200,
			reliefToClaimPence: 105_000
		},
		{
			row: 'salary sacrifice, bonus not pensionable',
			pension: {
				...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
				type: 'salary-sacrifice',
				relief: 'salary-sacrifice'
			},
			isPensionable: false,
			taxOwedPence: 2_773_200,
			reliefToClaimPence: 0
		},
		{
			row: 'salary sacrifice, bonus pensionable',
			pension: {
				...EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE,
				type: 'salary-sacrifice',
				relief: 'salary-sacrifice'
			},
			isPensionable: true,
			taxOwedPence: 2_733_200,
			reliefToClaimPence: 0
		}
	])(
		'should owe $taxOwedPence pence and claim $reliefToClaimPence pence with a bonus under $row',
		({ pension, isPensionable, taxOwedPence, reliefToClaimPence }) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 9_000_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension,
					bonus: { amountPence: 1_500_000, paydayNumber: 12, isPensionable }
				})
			);
			expect({
				taxOwedPence: result.taxOwed.taxPence,
				reliefToClaimPence: result.reliefToClaimPence
			}).toEqual({ taxOwedPence, reliefToClaimPence });
		}
	);

	// On £15.60 paid weekly with £130,000 on week 52, the limit holds £0.05 back in each week where
	// pay to date reaches a new whole pound, and nothing on week 52, whose £44,706.75 is under its
	// limit
	it('should name the 15 weeks held back before a large bonus', () => {
		expect(
			mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 1560,
					payFrequency: 'weekly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: 13_000_000, paydayNumber: 52, isPensionable: false }
				})
			).taxHeldBackOn
		).toEqual([4, 7, 10, 14, 17, 20, 24, 27, 30, 34, 37, 40, 44, 47, 50]);
	});

	// Worked by hand: £36,400 with a £1,000 bonus on the last ordinary payday. On weekly pay the
	// daily column is the payslip most weeks show ÷ 5, as with no bonus: £700.00 gives £140.00,
	// £91.60 £18.32, £36.64 £7.328 so £7.33, £571.76 £114.352 so £114.35 and £458.08 £91.616 so
	// £91.62. On monthly pay it is the year ÷ 260, which carries a share of the bonus: £37,399.96
	// gives £143.846 so £143.85, £4,964.00 £19.092 so £19.09, £1,985.96 £7.638 so £7.64, £30,450.00
	// £117.115 so £117.12, and £24,820.84 £95.464 so £95.46
	it.for<{ payFrequency: PayFrequency; paydayNumber: number; dailyPence: number[] }>([
		{ payFrequency: 'weekly', paydayNumber: 52, dailyPence: [14_000, 1832, 733, 11_435, 9162] },
		{ payFrequency: 'monthly', paydayNumber: 12, dailyPence: [14_385, 1909, 764, 11_712, 9546] }
	])(
		'should fill the daily column with a bonus on $payFrequency pay',
		({ payFrequency, paydayNumber, dailyPence }) => {
			const { lines } = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_640_000,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: 100_000, paydayNumber, isPensionable: false }
				})
			);
			expect(lines.map(({ valuesPence }) => valuesPence.at(-1))).toEqual(dailyPence);
		}
	);

	// Worked by hand, each with the bonus on month 12 of monthly pay. The refund note shows when
	// the year took a loan's repayments but its earnings for NI are below that loan's yearly
	// threshold. With Plans 1 and 2, Plan 1 has the lowest threshold, and £27,000.00 is not below
	// its £26,900. £29,385.00 is not below Plan 2's £29,385, but £29,384.99 is, with £444.00 taken.
	// At £15,516.66 the postgraduate loan took nothing, and at £15,516.67 it took £1.00
	it.for<{
		row: string;
		yearlySalaryPence: number;
		studentLoans: StudentLoans;
		bonusPence: number;
		yearLoanPence: number;
		isLoanRefundPossible: boolean;
	}>([
		{
			row: '£27,000.00 on Plan 1',
			yearlySalaryPence: 2_400_000,
			studentLoans: { plans: ['plan-1', 'plan-2'], hasPostgraduateLoan: false },
			bonusPence: 300_000,
			yearLoanPence: 24_800,
			isLoanRefundPossible: false
		},
		{
			row: 'Plan 2 at the threshold',
			yearlySalaryPence: 2_400_000,
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			bonusPence: 538_500,
			yearLoanPence: 44_400,
			isLoanRefundPossible: false
		},
		{
			row: 'Plan 2 a penny below it',
			yearlySalaryPence: 2_400_000,
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			bonusPence: 538_499,
			yearLoanPence: 44_400,
			isLoanRefundPossible: true
		},
		{
			row: 'the postgraduate loan with nothing taken',
			yearlySalaryPence: 1_500_000,
			studentLoans: { plans: [], hasPostgraduateLoan: true },
			bonusPence: 51_666,
			yearLoanPence: 0,
			isLoanRefundPossible: false
		},
		{
			row: 'the postgraduate loan with £1.00 taken',
			yearlySalaryPence: 1_500_000,
			studentLoans: { plans: [], hasPostgraduateLoan: true },
			bonusPence: 51_667,
			yearLoanPence: 100,
			isLoanRefundPossible: true
		}
	])(
		'should give the refund note as $isLoanRefundPossible with a bonus and $row',
		({ yearlySalaryPence, studentLoans, bonusPence, yearLoanPence, isLoanRefundPossible }) => {
			const result = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					studentLoans,
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
				})
			);
			// Each row ticks one kind of loan, so the other line is £0.00
			expect({
				yearLoanPence: result.year.studentLoanPence + result.year.postgraduateLoanPence,
				isLoanRefundPossible: result.isLoanRefundPossible
			}).toEqual({ yearLoanPence, isLoanRefundPossible });
		}
	);

	// The payslip and the year that the page reads beside the table hold the same figures as
	// the table's payslip and yearly columns, line by line, with both loans ticked and a
	// relief at source pension so that every line shows
	it.for<{ payFrequency: PayFrequency; paydayDate?: string }>([
		{ payFrequency: 'monthly' },
		{ payFrequency: 'weekly', paydayDate: '2026-04-06' },
		{ payFrequency: 'four-weekly', paydayDate: '2026-04-06' }
	])(
		'should match the payslip and year to the table on $payFrequency pay',
		({ payFrequency, paydayDate }) => {
			const { columns, lines, payslip, year } = mustSucceed(
				calculateTakeHome({
					yearlySalaryPence: 3_600_000,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate,
					studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
					pension: EMPLOYER_SCHEME_5_RELIEF_AT_SOURCE
				})
			);
			const columnOf = (kind: TakeHome['columns'][number]['kind']) =>
				lines.map(
					({ valuesPence }) => valuesPence[columns.findIndex((column) => column.kind === kind)]
				);
			expect({ payslip: columnOf('payslip'), year: columnOf('year') }).toEqual({
				payslip: lineFigures(payslip),
				year: lineFigures(year)
			});
		}
	);
});

describe('calculateTakeHome for a pension', () => {
	// A pension shows no NI or loan lines, though loans are ticked
	it('should show no NI or loan lines', () => {
		const taxCode = must(mustSucceed(readTaxCode('BR', [YEAR_2026_TO_2027], false)));
		const { lines } = mustSucceed(
			calculateTakeHome({
				yearlySalaryPence: 3_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
				isPensionIncome: true
			})
		);
		expect(lines.map(({ label }) => label)).toEqual([
			'Gross pay',
			'Income tax',
			'Take-home pay',
			'Taxable pay'
		]);
	});
});

describe('summariseYear', () => {
	// Worked by hand: £8,000 on 800T and £7,000 on 457L, both paid monthly, take £0.00 and £484.00.
	// The tax owed for the year is on both together: £15,000.00 less £12,570 = £2,430.00, × 20% =
	// £486.00, so £2.00 underpaid
	it('should work the tax owed once on both jobs together and the difference from both payslips', () => {
		const jobs: PayrollInput[] = [
			{
				yearlySalaryPence: 800_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode: must(mustSucceed(readTaxCode('800T', [YEAR_2026_TO_2027], false)))
			},
			{
				yearlySalaryPence: 700_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode: must(mustSucceed(readTaxCode('457L', [YEAR_2026_TO_2027], false)))
			}
		];
		const payrolls = jobs.map((input) => mustSucceed(runPayrollYear(input)));
		const summary = summariseYear(payrolls, YEAR_2026_TO_2027, undefined, false);
		expect({ ...summary.taxOwed, taxDifferencePence: summary.taxDifferencePence }).toMatchObject({
			personalAllowancePence: 1_257_000,
			taxableIncomePence: 243_000,
			taxPence: 48_600,
			taxDifferencePence: 200
		});
	});

	// Worked by hand: £24,000 paid monthly with a £3,000 bonus in month 12 repays Plan 2 on the
	// bonus payday, (£5,000.00 − £2,448.75) × 9% = £229.6125, so £229.00, on £27,000.00 of earnings
	// for the year. With a second job of £3,000 the earnings come to £30,000.00, not below the
	// £29,385 threshold, so no refund; a pension of £3,000 adds no earnings, so £27,000.00 is below
	// it
	it.for<{ row: string; isPensionIncome: boolean; isLoanRefundPossible: boolean }>([
		{ row: 'a second job', isPensionIncome: false, isLoanRefundPossible: false },
		{ row: 'a pension', isPensionIncome: true, isLoanRefundPossible: true }
	])(
		'should test the loan refund on both earnings added up, beside $row',
		({ isPensionIncome, isLoanRefundPossible }) => {
			const studentLoans: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: false };
			const jobs: PayrollInput[] = [
				{
					yearlySalaryPence: 2_400_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					studentLoans,
					bonus: { amountPence: 300_000, paydayNumber: 12, isPensionable: false }
				},
				{
					yearlySalaryPence: 300_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode: must(mustSucceed(readTaxCode('BR', [YEAR_2026_TO_2027], false))),
					studentLoans,
					isPensionIncome
				}
			];
			const payrolls = jobs.map((input) => mustSucceed(runPayrollYear(input)));
			expect(
				summariseYear(payrolls, YEAR_2026_TO_2027, studentLoans, false).isLoanRefundPossible
			).toBe(isLoanRefundPossible);
		}
	);
});

describe('layOutYearTotals', () => {
	// Made-up yearly figures, laid out as they are given
	const YEAR: PayFigures = {
		grossPayPence: 7_000_000,
		pensionPence: 0,
		incomeTaxPence: 1_148_400,
		nationalInsurancePence: 219_396,
		studentLoanPence: 94_800,
		postgraduateLoanPence: 0,
		takeHomePence: 5_537_404,
		taxablePayPence: 5_742_996,
		pensionTaxReliefPence: 0
	};
	const JOB: PayrollInput = {
		yearlySalaryPence: 4_000_000,
		payFrequency: 'monthly',
		taxYear: YEAR_2026_TO_2027,
		studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false }
	};
	const PENSION: PayrollInput = { ...JOB, yearlySalaryPence: 3_000_000, isPensionIncome: true };

	// A line shows when either job shows it, so a job's NI and loan show beside a pension's
	it('should show the lines either job shows, in one yearly column', () => {
		expect(layOutYearTotals([JOB, PENSION], YEAR)).toEqual({
			columns: [{ period: 'yearly', kind: 'year' }],
			lines: [
				{ label: 'Gross pay', valuesPence: [7_000_000] },
				{ label: 'Income tax', valuesPence: [1_148_400] },
				{ label: 'National Insurance', valuesPence: [219_396] },
				{ label: 'Student loan', valuesPence: [94_800] },
				{ label: 'Take-home pay', valuesPence: [5_537_404] },
				{ label: 'Taxable pay', valuesPence: [5_742_996] }
			]
		});
	});

	it('should show no NI or loan line for two pensions', () => {
		expect(layOutYearTotals([PENSION, PENSION], YEAR).lines.map(({ label }) => label)).toEqual([
			'Gross pay',
			'Income tax',
			'Take-home pay',
			'Taxable pay'
		]);
	});
});
