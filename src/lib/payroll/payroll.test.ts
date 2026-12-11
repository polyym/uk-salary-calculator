import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import type { Bonus } from './bonus.ts';
import type { Overtime } from './overtime.ts';
import type { ExtraPayday } from './paydays.ts';
import type { Pension } from './pension.ts';
import type { StudentLoans } from './student-loans.ts';
import { describe, expect, it } from 'vitest';
import {
	noSuchDCodeMessage,
	payCapMessage,
	PENSION_OVER_PAY_MESSAGE,
	PENSION_OVER_TAKE_HOME_MESSAGE
} from '#lib/errors.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import {
	incomeForYear,
	runPayrollYear,
	sumPayFigures,
	type PayFigures,
	type PayrollInput,
	type PayrollYear,
	type Payslip
} from './payroll.ts';
import { readTaxCode, type TaxCode } from './tax-code.ts';

// 2026 to 2027's figures for the rest of the UK: GOV.UK's "Rates and thresholds for employers
// 2026 to 2027", "Income Tax rates and allowances for current and previous tax years" for the
// income limit, table 9.2 of HMRC's NI guidance for software developers 2026 to 2027 v1.1
// and Appendix A of the Specification for PAYE Tax Table Routines v24.0, read 1 and 2
// December 2026, sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April
// 2026", and the Pensions Regulator's "Automatic enrolment earnings thresholds" with article 3
// of SI 2021/314, read 4 December 2026. The Scottish bands are Appendix B of the same
// specification, read 11 December 2026. Written out so that these tests do not change when the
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

// The pensions of the whole payroll rows below, as the form gives them
const AUTOMATIC_ENROLMENT_5_NET_PAY: Pension = {
	type: 'automatic-enrolment',
	relief: 'net-pay',
	contribution: { kind: 'percentage', rateBp: 500, base: 'qualifying-earnings' }
};
const AUTOMATIC_ENROLMENT_5_RELIEF_AT_SOURCE: Pension = {
	...AUTOMATIC_ENROLMENT_5_NET_PAY,
	relief: 'relief-at-source'
};
const SALARY_SACRIFICE_5_GROSS: Pension = {
	type: 'salary-sacrifice',
	relief: 'salary-sacrifice',
	contribution: { kind: 'percentage', rateBp: 500, base: 'gross-pay' }
};
const EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE: Pension = {
	type: 'employer-scheme',
	relief: 'relief-at-source',
	contribution: { kind: 'percentage', rateBp: 1000, base: 'gross-pay' }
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

describe('runPayrollYear', () => {
	// Worked by paragraphs 4.3 and 4.4 of the PAYE specification and section 5 of the NI guidance,
	// on 1257L. Taxable pay is pay less one period's free pay: £1,048.26 a month, £241.92 a week,
	// £483.84 for two weeks and £967.68 for four. Tax to date is worked on taxable pay to date cut
	// to whole pounds, so a payslip takes 20p more each time the cut pounds catch up. £35,000 paid
	// monthly is £2,916.67 a month, which leaves £1,868.41: months 3, 5, 8 and 10 take £373.80 and
	// the others £373.60. £12,570 paid monthly is £1,047.50 a month, below free pay and below the
	// primary threshold of £1,048
	it.for<{
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		grossPayPence: number;
		taxablePayPence: number;
		nationalInsurancePence: number;
		incomeTaxPence: number[];
	}>([
		{
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			grossPayPence: 300_000,
			taxablePayPence: 195_174,
			nationalInsurancePence: 15_616,
			incomeTaxPence: [
				39_020, 39_040, 39_040, 39_020, 39_040, 39_040, 39_040, 39_020, 39_040, 39_040, 39_040,
				39_020
			]
		},
		{
			yearlySalaryPence: 3_000_000,
			payFrequency: 'monthly',
			grossPayPence: 250_000,
			taxablePayPence: 145_174,
			nationalInsurancePence: 11_616,
			incomeTaxPence: [
				29_020, 29_040, 29_040, 29_020, 29_040, 29_040, 29_040, 29_020, 29_040, 29_040, 29_040,
				29_020
			]
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			grossPayPence: 291_667,
			taxablePayPence: 186_841,
			nationalInsurancePence: 14_949,
			incomeTaxPence: [
				37_360, 37_360, 37_380, 37_360, 37_380, 37_360, 37_360, 37_380, 37_360, 37_380, 37_360,
				37_360
			]
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			grossPayPence: 67_308,
			taxablePayPence: 43_116,
			nationalInsurancePence: 3449,
			incomeTaxPence: [
				8620, 8620, 8620, 8620, 8620, 8620, 8640, 8620, 8620, 8620, 8620, 8620, 8640, 8620, 8620,
				8620, 8620, 8620, 8640, 8620, 8620, 8620, 8620, 8620, 8640, 8620, 8620, 8620, 8620, 8620,
				8620, 8640, 8620, 8620, 8620, 8620, 8620, 8640, 8620, 8620, 8620, 8620, 8620, 8640, 8620,
				8620, 8620, 8620, 8620, 8640, 8620, 8620
			]
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			paydayDate: '2026-04-06',
			grossPayPence: 134_615,
			taxablePayPence: 86_231,
			nationalInsurancePence: 6897,
			incomeTaxPence: [
				17_240, 17_240, 17_240, 17_260, 17_240, 17_240, 17_260, 17_240, 17_240, 17_260, 17_240,
				17_240, 17_260, 17_240, 17_240, 17_240, 17_260, 17_240, 17_240, 17_260, 17_240, 17_240,
				17_260, 17_240, 17_240, 17_260
			]
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			grossPayPence: 269_231,
			taxablePayPence: 172_463,
			nationalInsurancePence: 13_802,
			incomeTaxPence: [
				34_480, 34_500, 34_480, 34_500, 34_500, 34_480, 34_500, 34_500, 34_480, 34_500, 34_480,
				34_500, 34_500
			]
		},
		{
			yearlySalaryPence: 3_120_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			grossPayPence: 60_000,
			taxablePayPence: 35_808,
			nationalInsurancePence: 2864,
			incomeTaxPence: [
				7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7180, 7160, 7160,
				7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7160, 7180, 7160, 7160, 7160, 7160, 7160,
				7160, 7160, 7160, 7160, 7160, 7160, 7160, 7180, 7160, 7160, 7160, 7160, 7160, 7160, 7160,
				7160, 7160, 7160, 7160, 7180, 7160, 7160
			]
		},
		{
			yearlySalaryPence: 1_257_000,
			payFrequency: 'monthly',
			grossPayPence: 104_750,
			taxablePayPence: 0,
			nationalInsurancePence: 0,
			incomeTaxPence: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
		},
		{
			yearlySalaryPence: 0,
			payFrequency: 'monthly',
			grossPayPence: 0,
			taxablePayPence: 0,
			nationalInsurancePence: 0,
			incomeTaxPence: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
		}
	])(
		'should run $payFrequency payslips of $grossPayPence pence for $yearlySalaryPence pence a year',
		({
			yearlySalaryPence,
			payFrequency,
			paydayDate,
			grossPayPence,
			taxablePayPence,
			nationalInsurancePence,
			incomeTaxPence
		}) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate
				})
			);
			// One payslip for each tax figure, in order, each holding these figures and more
			expect(payslips).toMatchObject(
				incomeTaxPence.map((taxPence) => ({
					grossPayPence,
					taxablePayPence,
					incomeTaxPence: taxPence,
					nationalInsurancePence
				}))
			);
		}
	);

	// A cycle first paid on Monday 6 April 2026 has an extra payday on Monday 5 April 2027, taxed
	// on its own on the week 1, 2 or 4 table, since free pay of 52 × £241.92 = £12,579.84 is far
	// below the year's pay (CWG2 2026 to 2027 paragraph 1.13.1). Take-home pay is £673.08 − £86.20
	// − £34.49 = £552.39, £1,346.15 − £172.40 − £68.97 = £1,104.78, £2,692.31 − £344.80 − £138.02 =
	// £2,209.49 and £600.00 − £71.60 − £28.64 = £499.76. A Saturday cycle in 2024 to 2025 has its
	// extra payday on Saturday 5 April 2025. The payslip keeps the payday's own week number, and no
	// tax here reaches half the pay
	it.for<{
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		taxYear: TaxYear;
		paydayDate: string;
		extraPayslip: Payslip & ExtraPayday;
	}>([
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			extraPayslip: {
				grossPayPence: 67_308,
				pensionPence: 0,
				taxablePayPence: 43_116,
				incomeTaxPence: 8620,
				nationalInsurancePence: 3449,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 55_239,
				pensionTaxReliefPence: 0,
				paydayNumber: 53,
				taxPeriod: 53,
				isTaxHeldBack: false,
				date: '2027-04-05',
				weekNumber: 53
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			extraPayslip: {
				grossPayPence: 134_615,
				pensionPence: 0,
				taxablePayPence: 86_231,
				incomeTaxPence: 17_240,
				nationalInsurancePence: 6897,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 110_478,
				pensionTaxReliefPence: 0,
				paydayNumber: 27,
				taxPeriod: 54,
				isTaxHeldBack: false,
				date: '2027-04-05',
				weekNumber: 54
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'four-weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			extraPayslip: {
				grossPayPence: 269_231,
				pensionPence: 0,
				taxablePayPence: 172_463,
				incomeTaxPence: 34_480,
				nationalInsurancePence: 13_802,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 220_949,
				pensionTaxReliefPence: 0,
				paydayNumber: 14,
				taxPeriod: 56,
				isTaxHeldBack: false,
				date: '2027-04-05',
				weekNumber: 56
			}
		},
		{
			yearlySalaryPence: 3_120_000,
			payFrequency: 'weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			extraPayslip: {
				grossPayPence: 60_000,
				pensionPence: 0,
				taxablePayPence: 35_808,
				incomeTaxPence: 7160,
				nationalInsurancePence: 2864,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 49_976,
				pensionTaxReliefPence: 0,
				paydayNumber: 53,
				taxPeriod: 53,
				isTaxHeldBack: false,
				date: '2027-04-05',
				weekNumber: 53
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			taxYear: YEAR_2024_TO_2025,
			paydayDate: '2024-04-06',
			extraPayslip: {
				grossPayPence: 67_308,
				pensionPence: 0,
				taxablePayPence: 43_116,
				incomeTaxPence: 8620,
				nationalInsurancePence: 3449,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 55_239,
				pensionTaxReliefPence: 0,
				paydayNumber: 53,
				taxPeriod: 53,
				isTaxHeldBack: false,
				date: '2025-04-05',
				weekNumber: 53
			}
		}
	])(
		'should add an extra $payFrequency payslip to $yearlySalaryPence pence a year from $paydayDate',
		({ yearlySalaryPence, payFrequency, taxYear, paydayDate, extraPayslip }) => {
			expect(
				mustSucceed(runPayrollYear({ yearlySalaryPence, payFrequency, taxYear, paydayDate }))
					.extraPayslip
			).toEqual(extraPayslip);
		}
	);

	it('should run 52 payslips and no extra one for weekly pay with no payday date', () => {
		const { payslips, extraPayslip } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		expect(payslips).toHaveLength(52);
		expect(extraPayslip).toBeUndefined();
	});

	// Each figure summed over the payslips above, the extra one included, with take-home pay worked
	// as gross pay less tax and NI. £110,000 paid monthly is £9,166.67 a month on 757T: free pay
	// £631.59, taxable pay to date at month 12 £102,420.96, cut to £102,420 for tax of £33,428.00,
	// and NI £251.28 and £99.55, £350.83 a month. £111,000 paid monthly is £9,250.00 a month on
	// 707T: free pay £589.92, taxable pay £103,920.96, tax £34,028.00 and NI £352.50 a month
	it.for<{
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		paydays: number;
		year: PayFigures;
	}>([
		{
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 3_600_000,
				pensionPence: 0,
				taxablePayPence: 2_342_088,
				incomeTaxPence: 468_400,
				nationalInsurancePence: 187_392,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_944_208,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_000_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 3_000_000,
				pensionPence: 0,
				taxablePayPence: 1_742_088,
				incomeTaxPence: 348_400,
				nationalInsurancePence: 139_392,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_512_208,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 3_500_004,
				pensionPence: 0,
				taxablePayPence: 2_242_092,
				incomeTaxPence: 448_400,
				nationalInsurancePence: 179_388,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_872_216,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydays: 52,
			year: {
				grossPayPence: 3_500_016,
				pensionPence: 0,
				taxablePayPence: 2_242_032,
				incomeTaxPence: 448_400,
				nationalInsurancePence: 179_348,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_872_268,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			paydays: 53,
			year: {
				grossPayPence: 3_567_324,
				pensionPence: 0,
				taxablePayPence: 2_285_148,
				incomeTaxPence: 457_020,
				nationalInsurancePence: 182_797,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_927_507,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			paydayDate: '2026-04-06',
			paydays: 27,
			year: {
				grossPayPence: 3_634_605,
				pensionPence: 0,
				taxablePayPence: 2_328_237,
				incomeTaxPence: 465_640,
				nationalInsurancePence: 186_219,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_982_746,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_500_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			paydays: 14,
			year: {
				grossPayPence: 3_769_234,
				pensionPence: 0,
				taxablePayPence: 2_414_482,
				incomeTaxPence: 482_880,
				nationalInsurancePence: 193_228,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 3_093_126,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 3_120_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			paydays: 53,
			year: {
				grossPayPence: 3_180_000,
				pensionPence: 0,
				taxablePayPence: 1_897_824,
				incomeTaxPence: 379_560,
				nationalInsurancePence: 151_792,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_648_648,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 1_257_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 1_257_000,
				pensionPence: 0,
				taxablePayPence: 0,
				incomeTaxPence: 0,
				nationalInsurancePence: 0,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 1_257_000,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 0,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 0,
				pensionPence: 0,
				taxablePayPence: 0,
				incomeTaxPence: 0,
				nationalInsurancePence: 0,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 0,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 11_000_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 11_000_004,
				pensionPence: 0,
				taxablePayPence: 10_242_096,
				incomeTaxPence: 3_342_800,
				nationalInsurancePence: 420_996,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 7_236_208,
				pensionTaxReliefPence: 0
			}
		},
		{
			yearlySalaryPence: 11_100_000,
			payFrequency: 'monthly',
			paydays: 12,
			year: {
				grossPayPence: 11_100_000,
				pensionPence: 0,
				taxablePayPence: 10_392_096,
				incomeTaxPence: 3_402_800,
				nationalInsurancePence: 423_000,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 7_274_200,
				pensionTaxReliefPence: 0
			}
		}
	])(
		'should sum the $paydays $payFrequency payslips of $yearlySalaryPence pence a year',
		({ yearlySalaryPence, payFrequency, paydayDate, year }) => {
			expect(
				mustSucceed(
					runPayrollYear({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate
					})
				).year
			).toEqual(year);
		}
	);

	// In the rest of the UK in 2026 to 2027, from £110,000 to £111,000 paid monthly, pay rises
	// £999.96, tax £600.00 and NI £20.04, so take-home pay rises £379.92, not the £380 of annual
	// figures
	it('should raise take-home pay by £379.92 from £110,000 to £111,000 paid monthly', () => {
		const before = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 11_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		const after = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 11_100_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027
			})
		);
		expect(after.year.takeHomePence - before.year.takeHomePence).toBe(37_992);
	});

	// The code comes from the year's pay, the sum of every payday's pay, through the taper of the
	// personal allowance. Paid monthly, £100,000 comes to £99,999.96 and keeps 1257L. £100,001
	// comes to £100,001.04, which cuts the allowance by 52p to £12,570 rounded up, so 1257L, and
	// £110,000 comes to £110,000.04, which cuts it by £5,000.02 to £7,570 rounded up, so 757T.
	// £100,002 paid two-weekly is £3,846.23 a payday: 26 paydays come to £100,001.98, which cuts
	// the allowance by 99p to £12,570 rounded up, so 1257L, where the salary itself would give
	// 1256T. £95,000 paid four-weekly is £7,307.69 a payday. First paid on Tuesday 7 April 2026,
	// the year has 13 paydays and no extra one, which come to £94,999.97 and keep 1257L. First paid
	// on Monday 6 April 2026 it has 14, which come to £102,307.66 and cut the allowance by
	// £1,153.83 to £11,417 rounded up, so 1141T
	it.for<{
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		paydays: number;
		taxCodeLabel: string;
	}>([
		{ yearlySalaryPence: 0, payFrequency: 'monthly', paydays: 12, taxCodeLabel: '1257L' },
		{ yearlySalaryPence: 10_000_000, payFrequency: 'monthly', paydays: 12, taxCodeLabel: '1257L' },
		{ yearlySalaryPence: 10_000_100, payFrequency: 'monthly', paydays: 12, taxCodeLabel: '1257L' },
		{ yearlySalaryPence: 11_000_000, payFrequency: 'monthly', paydays: 12, taxCodeLabel: '757T' },
		{
			yearlySalaryPence: 10_000_200,
			payFrequency: 'two-weekly',
			paydays: 26,
			taxCodeLabel: '1257L'
		},
		{
			yearlySalaryPence: 9_500_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-07',
			paydays: 13,
			taxCodeLabel: '1257L'
		},
		{
			yearlySalaryPence: 9_500_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			paydays: 14,
			taxCodeLabel: '1141T'
		}
	])(
		'should use $taxCodeLabel on $paydays $payFrequency paydays of $yearlySalaryPence pence a year',
		({ yearlySalaryPence, payFrequency, paydayDate, taxCodeLabel }) => {
			expect(
				mustSucceed(
					runPayrollYear({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate
					})
				).taxCode.label
			).toBe(taxCodeLabel);
		}
	);

	// Over salaries from £0 to £200,000 in steps of £100, at each pay frequency, with and without
	// an extra payday, on the code built from the pay: take-home pay is gross pay less tax and NI,
	// no figure is below 0, no payday's tax is more than half its pay, and take-home pay rises with
	// the salary. £100 is a step that rounding cannot outweigh: across every whole pound up to
	// £200,000 at these cycles, the smallest gain in take-home pay is £33.62, from £100,222 to
	// £100,322 paid two-weekly with no extra payday
	it('should hold every invariant across a sweep of salaries', () => {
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
			// Below any take-home pay, so that £0 has something to rise from
			let lastTakeHomePence = -1;
			for (
				let yearlySalaryPence = 0;
				yearlySalaryPence <= 20_000_000;
				yearlySalaryPence += 10_000
			) {
				const { payslips, extraPayslip, year } = mustSucceed(
					runPayrollYear({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate
					})
				);
				const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
				const where = `${payFrequency} ${String(paydayDate)} ${String(yearlySalaryPence)}`;
				for (const figures of [...everyPayslip, year]) {
					const {
						grossPayPence,
						taxablePayPence,
						incomeTaxPence,
						nationalInsurancePence,
						takeHomePence
					} = figures;
					if (takeHomePence !== grossPayPence - incomeTaxPence - nationalInsurancePence) {
						failures.push(`${where}: take-home pay is not gross pay less tax and NI`);
					}
					if (
						Math.min(
							grossPayPence,
							taxablePayPence,
							incomeTaxPence,
							nationalInsurancePence,
							takeHomePence
						) < 0
					) {
						failures.push(`${where}: a figure is below 0`);
					}
				}
				for (const payslip of everyPayslip) {
					if (2 * payslip.incomeTaxPence > payslip.grossPayPence) {
						failures.push(`${where}: tax is more than half a payday's pay`);
					}
				}
				if (year.takeHomePence <= lastTakeHomePence) {
					failures.push(`${where}: take-home pay did not rise`);
				}
				lastTakeHomePence = year.takeHomePence;
			}
		}
		expect(failures).toEqual([]);
	});

	// K2000 monthly at £6,000 a year, £500.00 a month: additional pay is £1,667.43 a month, so tax
	// due is £433.40 in month 1, £616.80 in month 2 and £2,451.80 in month 12, each above the limit
	// of half of £500.00, £250.00. Each payslip takes £250.00, and only that counts as deducted, so
	// the tax held back keeps growing. On K2000 M1 every month is month 1, £433.40 due and £250.00
	// taken. NI is £0 below the £1,048 threshold. Each payslip shows taxable pay of £500.00 +
	// £1,667.43 = £2,167.43, and the year 12 times it
	it.for<{ text: string }>([{ text: 'K2000' }, { text: 'K2000 M1' }])(
		'should hold tax back to half the pay every month on $text',
		({ text }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
			const { payslips, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 600_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			);
			expect(payslips).toEqual(
				Array.from({ length: 12 }, (element, index) => ({
					grossPayPence: 50_000,
					pensionPence: 0,
					incomeTaxPence: 25_000,
					nationalInsurancePence: 0,
					studentLoanPence: 0,
					postgraduateLoanPence: 0,
					takeHomePence: 25_000,
					pensionTaxReliefPence: 0,
					taxablePayPence: 216_743,
					paydayNumber: index + 1,
					taxPeriod: index + 1,
					isTaxHeldBack: true
				}))
			);
			expect(year).toEqual({
				grossPayPence: 600_000,
				pensionPence: 0,
				incomeTaxPence: 300_000,
				nationalInsurancePence: 0,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 300_000,
				pensionTaxReliefPence: 0,
				taxablePayPence: 2_600_916
			});
		}
	);

	// Worked by hand: the limit is half of pay for income tax, after a net pay contribution. K2000
	// at £6,000 a year paid monthly, £500.00 a month, with net pay of 10% of gross pay, £50.00,
	// leaves £450.00 of pay for tax, so the limit is £225.00, not half of £500.00. Month 1's tax
	// due is £450.00 plus £1,667.43 of additional pay, £2,117.43, cut to £2,117, × 20% = £423.40;
	// each later month's is larger, since only the £225.00 taken counts as deducted, and month 12's
	// £25,409 to date stays in the basic band. So every month takes £225.00 and holds tax back. NI
	// is £0 below the £1,048 threshold, so take-home is £500.00 − £50.00 − £225.00 = £225.00, and
	// the year takes 12 × £225.00 = £2,700.00 of tax
	it('should hold tax back to half the pay for tax after a net pay pension on K2000', () => {
		const taxCode = must(mustSucceed(readTaxCode('K2000', [YEAR_2026_TO_2027], false)));
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode,
				pension: {
					type: 'employer-scheme',
					relief: 'net-pay',
					contribution: { kind: 'percentage', rateBp: 1000, base: 'gross-pay' }
				}
			})
		);
		expect(
			payslips.map(({ pensionPence, incomeTaxPence, takeHomePence, isTaxHeldBack }) => ({
				pensionPence,
				incomeTaxPence,
				takeHomePence,
				isTaxHeldBack
			}))
		).toEqual(
			Array.from({ length: 12 }, () => ({
				pensionPence: 5000,
				incomeTaxPence: 22_500,
				takeHomePence: 22_500,
				isTaxHeldBack: true
			}))
		);
		expect(year.incomeTaxPence).toBe(270_000);
	});

	// Worked by hand: K100 at £668 a year paid monthly, £55.67 a month. Additional pay is £1,009 ÷
	// 12 = £84.0833, up to £84.09, so each payslip shows taxable pay of £139.76, and the limit is
	// half of £55.67, £27.835, down to £27.83. Month 1: £139.76, cut to £139, × 20% = £27.80, under
	// the limit. Month 2: £279.52, cut to £279, × 20% = £55.80, less £27.80 = £28.00 due and £27.83
	// taken. Month 3: £419 × 20% = £83.80 less £55.63 = £28.17 due. Month 4: £559 × 20% = £111.80
	// less £83.46 = £28.34 due. Month 5: £698.80, cut to £698, × 20% = £139.60 less £111.29 =
	// £28.31 due. Only tax taken counts as deducted, so the held-back tax keeps the tax due above
	// the limit and every month from 2 to 12 takes £27.83; had the held-back tax counted, month 5
	// would take £139.60 less £111.80 = £27.80. The year takes £27.80 + 11 × £27.83 = £333.93,
	// against tax to date at month 12 of £1,677.12, cut to £1,677, × 20% = £335.40, so £1.47 is
	// still held back at the end of the year
	it('should collect tax held back on later paydays of a cumulative code', () => {
		const taxCode = must(mustSucceed(readTaxCode('K100', [YEAR_2026_TO_2027], false)));
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 66_800,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode
			})
		);
		expect(
			payslips.map(({ incomeTaxPence, isTaxHeldBack, taxablePayPence }) => ({
				incomeTaxPence,
				isTaxHeldBack,
				taxablePayPence
			}))
		).toEqual([
			{ incomeTaxPence: 2780, isTaxHeldBack: false, taxablePayPence: 13_976 },
			...Array.from({ length: 11 }, () => ({
				incomeTaxPence: 2783,
				isTaxHeldBack: true,
				taxablePayPence: 13_976
			}))
		]);
		expect(year.incomeTaxPence).toBe(33_393);
	});

	// £24,006 a year paid monthly, £2,000.50 a month. BR cumulative: pay to date cut to whole
	// pounds is £2,000 in month 1 and £4,001 in month 2, so £400.00 then £800.20 less £400.00 =
	// £400.20, and the months go on taking £400.00 and £400.20 in turn, £24,006 × 20% = £4,801.20
	// for the year. BR M1 takes £2,000 × 20% = £400.00 every month, and D0 M1 and D1 M1 £2,000 ×
	// 40% = £800.00 and × 45% = £900.00, under the limit of half of £2,000.50, £1,000.25. NT takes
	// nothing on either basis
	it.for<{ text: string; monthTaxPence: number[]; yearTaxPence: number }>([
		{
			text: 'BR',
			monthTaxPence: [
				40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000,
				40_020
			],
			yearTaxPence: 480_120
		},
		{
			text: 'BR M1',
			monthTaxPence: Array.from({ length: 12 }, () => 40_000),
			yearTaxPence: 480_000
		},
		{
			text: 'D0 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 80_000),
			yearTaxPence: 960_000
		},
		{
			text: 'D1 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 90_000),
			yearTaxPence: 1_080_000
		},
		{ text: 'NT', monthTaxPence: Array.from({ length: 12 }, () => 0), yearTaxPence: 0 },
		{ text: 'NT M1', monthTaxPence: Array.from({ length: 12 }, () => 0), yearTaxPence: 0 }
	])(
		'should take $yearTaxPence pence a year on $text at £2,000.50 a month',
		({ text, monthTaxPence, yearTaxPence }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
			const { payslips, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 2_400_600,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			);
			expect(payslips.map(({ incomeTaxPence }) => incomeTaxPence)).toEqual(monthTaxPence);
			expect(year.incomeTaxPence).toBe(yearTaxPence);
		}
	);

	// 1257L weekly from Monday 6 April 2026, so the extra payday is Monday 5 April 2027. £237.35 a
	// week makes a year of 53 × £237.35 = £12,579.55, within free pay of 52 × £241.92 = £12,579.84,
	// so CWG2 paragraph 1.13.1 takes nothing. £237.36 makes £12,580.08, which is over, so the
	// payday is taxed alone, and £237.36 less £241.92 is below £0: nothing either. Both are under
	// the £242 NI threshold
	it.for<{ yearlySalaryPence: number; payPence: number }>([
		{ yearlySalaryPence: 1_234_220, payPence: 23_735 },
		{ yearlySalaryPence: 1_234_272, payPence: 23_736 }
	])(
		'should take no tax on the extra payday at $payPence pence a week',
		({ yearlySalaryPence, payPence }) => {
			expect(
				mustSucceed(
					runPayrollYear({
						yearlySalaryPence,
						payFrequency: 'weekly',
						taxYear: YEAR_2026_TO_2027,
						paydayDate: '2026-04-06'
					})
				).extraPayslip
			).toEqual({
				grossPayPence: payPence,
				pensionPence: 0,
				incomeTaxPence: 0,
				nationalInsurancePence: 0,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: payPence,
				pensionTaxReliefPence: 0,
				taxablePayPence: 0,
				paydayNumber: 53,
				taxPeriod: 53,
				isTaxHeldBack: false,
				date: '2027-04-05',
				weekNumber: 53
			});
		}
	);

	// £35,000 weekly from Monday 6 April 2026, £673.08 a payday. The extra payday is taxed alone on
	// the week 1 table. 1257L W1, as 1257L: £673.08 less £241.92 = £431.16, cut to £431, × 20% =
	// £86.20. K100: £1,009 ÷ 52 = £19.4038, up to £19.41, so £692.49, cut to £692, under £725, ×
	// 20% = £138.40. BR: £673 × 20% = £134.60. On 1257L weeks 1 to 52 take £4,484.00, so the year
	// is £4,570.20; on 1257L W1 every payday takes £86.20, 53 × £86.20 = £4,568.60
	it.for<{ text: string; extraTaxPence: number }>([
		{ text: '1257L W1', extraTaxPence: 8620 },
		{ text: 'K100', extraTaxPence: 13_840 },
		{ text: 'BR', extraTaxPence: 13_460 }
	])('should take $extraTaxPence pence on the extra payday on $text', ({ text, extraTaxPence }) => {
		const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
		const { extraPayslip } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				taxCode
			})
		);
		expect(extraPayslip?.incomeTaxPence).toBe(extraTaxPence);
	});

	it('should take £4,568.60 in the year on 1257L W1', () => {
		const taxCode = must(mustSucceed(readTaxCode('1257L W1', [YEAR_2026_TO_2027], false)));
		const { year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				taxCode
			})
		);
		expect(year.incomeTaxPence).toBe(456_860);
	});

	// £30,000 paid monthly, £2,500.00 a month, which leaves £2,500.00 less £1,048.26 = £1,451.74 of
	// taxable pay a month. C1257L, cumulative as 1257L is, cuts taxable pay to date, n × £1,451.74,
	// to whole pounds, and the pence cut off in months 1 to 12 are 74p, 48p, 22p, 96p, 70p, 44p,
	// 18p, 92p, 66p, 40p, 14p and 88p. Where they fall from the month before, the month gains
	// £1,452 of whole pounds and takes £290.40; in months 1, 4, 8 and 12 they rise, so the month
	// gains £1,451 and takes £290.20. Tax to date runs £290.20, £580.60, £871.00, £1,161.20 and so
	// on, to £30,000.00 less £12,579.12 = £17,420.88 at month 12, cut to £17,420, × 20% =
	// £3,484.00. 1257L M1 takes £1,451.74, cut to £1,451, × 20% = £290.20 every month, 12 × £290.20
	// = £3,482.40
	it.for<{ text: string; monthTaxPence: number[]; yearTaxPence: number }>([
		{
			text: 'C1257L',
			monthTaxPence: [
				29_020, 29_040, 29_040, 29_020, 29_040, 29_040, 29_040, 29_020, 29_040, 29_040, 29_040,
				29_020
			],
			yearTaxPence: 348_400
		},
		{
			text: '1257L M1',
			monthTaxPence: Array.from({ length: 12 }, () => 29_020),
			yearTaxPence: 348_240
		}
	])(
		'should take $yearTaxPence pence a year on $text at £30,000',
		({ text, monthTaxPence, yearTaxPence }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false)));
			const { payslips, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 3_000_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode
				})
			);
			expect(payslips.map(({ incomeTaxPence }) => incomeTaxPence)).toEqual(monthTaxPence);
			expect(year.incomeTaxPence).toBe(yearTaxPence);
		}
	);

	// Worked by hand: £35,000 paid monthly, £2,916.67 a month, automatic enrolment at 5% of
	// qualifying earnings, (£2,916.67 − £520) × 5% = £119.8335, so £119.83. Net pay takes it before
	// tax: £2,796.84 less free pay £1,048.26 is £1,748.58, cut to £1,748, £349.60 in month 1, and
	// £33,562.08 to date at month 12 less £12,579.12, cut to £20,982, £4,196.40 for the year.
	// Relief at source leaves tax as with no pension, £373.60 in month 1 and £4,484.00 for the
	// year, and the worker pays £119.83 less HMRC's £23.97 (£23.966), £95.86. NI is £149.49 on the
	// whole £2,916.67 either way
	it.for<{ row: string; pension: Pension; payslip: PayFigures; year: PayFigures }>([
		{
			row: 'net pay',
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			payslip: {
				grossPayPence: 291_667,
				pensionPence: 11_983,
				incomeTaxPence: 34_960,
				nationalInsurancePence: 14_949,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 229_775,
				taxablePayPence: 174_858,
				pensionTaxReliefPence: 0
			},
			year: {
				grossPayPence: 3_500_004,
				pensionPence: 143_796,
				incomeTaxPence: 419_640,
				nationalInsurancePence: 179_388,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_757_180,
				taxablePayPence: 2_098_296,
				pensionTaxReliefPence: 0
			}
		},
		{
			row: 'relief at source',
			pension: AUTOMATIC_ENROLMENT_5_RELIEF_AT_SOURCE,
			payslip: {
				grossPayPence: 291_667,
				pensionPence: 9586,
				incomeTaxPence: 37_360,
				nationalInsurancePence: 14_949,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 229_772,
				taxablePayPence: 186_841,
				pensionTaxReliefPence: 2397
			},
			year: {
				grossPayPence: 3_500_004,
				pensionPence: 115_032,
				incomeTaxPence: 448_400,
				nationalInsurancePence: 179_388,
				studentLoanPence: 0,
				postgraduateLoanPence: 0,
				takeHomePence: 2_757_184,
				taxablePayPence: 2_242_092,
				pensionTaxReliefPence: 28_764
			}
		}
	])('should run a 5% automatic enrolment pension by $row', ({ pension, payslip, year }) => {
		const payroll = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension
			})
		);
		expect(payroll.payslips[0]).toMatchObject(payslip);
		expect(payroll.year).toEqual(year);
	});

	// Worked by hand: £35,000 paid monthly, salary sacrifice of 5% of gross pay, £145.8335, so
	// £145.83, which leaves cash pay of £2,770.84 for NI, the loan and tax. NI (£2,770.84 − £1,048)
	// × 8% = £137.8272, so £137.83; month 1 tax £1,722.58 cut to £1,722, £344.40; Plan 2 (£2,770.84
	// − £2,448.75) × 9% = £28.9881, so £28.00. The year: tax on £20,670 is £4,134.00, and take-home
	// £35,000.04 less £1,749.96, £4,134.00, £1,653.96 and 12 × £28.00 = £336.00 is £27,126.12
	it('should take a salary sacrifice before NI, the loan and tax', () => {
		const payroll = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
				pension: SALARY_SACRIFICE_5_GROSS
			})
		);
		expect(payroll.payslips[0]).toMatchObject({
			grossPayPence: 291_667,
			pensionPence: 14_583,
			incomeTaxPence: 34_440,
			nationalInsurancePence: 13_783,
			studentLoanPence: 2800,
			takeHomePence: 226_061,
			taxablePayPence: 172_258,
			pensionTaxReliefPence: 0
		});
		expect(payroll.year).toEqual({
			grossPayPence: 3_500_004,
			pensionPence: 174_996,
			incomeTaxPence: 413_400,
			nationalInsurancePence: 165_396,
			studentLoanPence: 33_600,
			postgraduateLoanPence: 0,
			takeHomePence: 2_712_612,
			taxablePayPence: 2_067_096,
			pensionTaxReliefPence: 0
		});
	});

	// The year's incomes and the figures the year's summary needs, from the rows above. Net pay
	// lowers both incomes to £35,000.04 less £1,437.96, £33,562.08, and leaves earnings for NI at
	// £35,000.04. Relief at source lowers adjusted net income alone, and its gross contributions
	// are 12 × £119.83 = £1,437.96. A salary sacrifice lowers all three to 12 × £2,770.84 =
	// £33,250.08. £110,000 at 10% of gross pay by relief at source is £916.67 a month, so 12 ×
	// £916.67 = £11,000.04 and adjusted net income £99,000.00, which keeps 1257L where gross pay
	// alone would give 757T
	it.for<{
		row: string;
		yearlySalaryPence: number;
		pension: Pension;
		taxCodeLabel: string;
		year: Pick<
			PayrollYear,
			'income' | 'earningsForNationalInsurancePence' | 'reliefAtSourceContributionsPence'
		>;
	}>([
		{
			row: 'a 5% pension by net pay',
			yearlySalaryPence: 3_500_000,
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			taxCodeLabel: '1257L',
			year: {
				income: { netIncomePence: 3_356_208, adjustedNetIncomePence: 3_356_208 },
				earningsForNationalInsurancePence: 3_500_004,
				reliefAtSourceContributionsPence: 0
			}
		},
		{
			row: 'a 5% pension by relief at source',
			yearlySalaryPence: 3_500_000,
			pension: AUTOMATIC_ENROLMENT_5_RELIEF_AT_SOURCE,
			taxCodeLabel: '1257L',
			year: {
				income: { netIncomePence: 3_500_004, adjustedNetIncomePence: 3_356_208 },
				earningsForNationalInsurancePence: 3_500_004,
				reliefAtSourceContributionsPence: 143_796
			}
		},
		{
			row: 'a 5% salary sacrifice',
			yearlySalaryPence: 3_500_000,
			pension: SALARY_SACRIFICE_5_GROSS,
			taxCodeLabel: '1257L',
			year: {
				income: { netIncomePence: 3_325_008, adjustedNetIncomePence: 3_325_008 },
				earningsForNationalInsurancePence: 3_325_008,
				reliefAtSourceContributionsPence: 0
			}
		},
		{
			row: 'a 10% pension by relief at source on £110,000',
			yearlySalaryPence: 11_000_000,
			pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
			taxCodeLabel: '1257L',
			year: {
				income: { netIncomePence: 11_000_004, adjustedNetIncomePence: 9_900_000 },
				earningsForNationalInsurancePence: 11_000_004,
				reliefAtSourceContributionsPence: 1_100_004
			}
		},
		{
			row: 'a 10% pension by net pay on £110,000',
			yearlySalaryPence: 11_000_000,
			pension: { ...EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE, relief: 'net-pay' },
			taxCodeLabel: '1257L',
			year: {
				income: { netIncomePence: 9_900_000, adjustedNetIncomePence: 9_900_000 },
				earningsForNationalInsurancePence: 11_000_004,
				reliefAtSourceContributionsPence: 0
			}
		}
	])(
		'should give the year incomes with $row',
		({ yearlySalaryPence, pension, taxCodeLabel, year }) => {
			const payroll = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension
				})
			);
			expect(payroll).toMatchObject(year);
			expect(payroll.taxCode.label).toBe(taxCodeLabel);
		}
	);

	// £110,000 paid monthly with 10% of gross pay by relief at source: HMRC's part of £916.67 is
	// £183.334, so £183.33, and the worker pays £733.34; over the year £8,800.08 and £2,199.96
	it('should split a relief at source contribution between the worker and HMRC', () => {
		const payroll = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 11_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE
			})
		);
		expect(payroll.payslips[0]).toMatchObject({
			pensionPence: 73_334,
			pensionTaxReliefPence: 18_333
		});
		expect(payroll.year).toMatchObject({ pensionPence: 880_008, pensionTaxReliefPence: 219_996 });
	});

	// Worked by hand: £35,000 paid weekly from Monday 6 April 2026, £673.08 a payday, with the
	// extra payday on Monday 5 April 2027. 5% of qualifying earnings is (£673.08 − £120) × 5% =
	// £27.654, so £27.65 on all 53 paydays, £1,465.45. £100 a month is £100 × 12 ÷ 52 = £23.077, so
	// £23.08 on all 53, £1,223.24, a fixed amount taken again on the extra one
	it.for<{ row: string; pension: Pension; paydayPence: number; yearPence: number }>([
		{
			row: '5% of qualifying earnings',
			pension: AUTOMATIC_ENROLMENT_5_NET_PAY,
			paydayPence: 2765,
			yearPence: 146_545
		},
		{
			row: '£100 a month',
			pension: {
				type: 'employer-scheme',
				relief: 'net-pay',
				contribution: { kind: 'fixed', amountPence: 10_000, amountPeriod: 'monthly' }
			},
			paydayPence: 2308,
			yearPence: 122_324
		}
	])(
		'should take a pension of $row on the extra payday too',
		({ pension, paydayPence, yearPence }) => {
			const { payslips, extraPayslip, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 3_500_000,
					payFrequency: 'weekly',
					taxYear: YEAR_2026_TO_2027,
					paydayDate: '2026-04-06',
					pension
				})
			);
			const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
			expect(everyPayslip.map(({ pensionPence }) => pensionPence)).toEqual(
				Array.from({ length: 53 }, () => paydayPence)
			);
			expect(year.pensionPence).toBe(yearPence);
		}
	);

	// Worked by hand: £35,000 paid monthly with Plan 2 and £200.00 a month into a pension. A salary
	// sacrifice lowers the loan's earnings to £2,716.67, so £267.92 × 9% = £24.1128, £24.00; net
	// pay and relief at source leave them at £2,916.67, £467.92 × 9% = £42.1128, £42.00
	it.for<{ relief: Pension['relief']; type: Pension['type']; loanPence: number }>([
		{ relief: 'salary-sacrifice', type: 'salary-sacrifice', loanPence: 2400 },
		{ relief: 'net-pay', type: 'employer-scheme', loanPence: 4200 },
		{ relief: 'relief-at-source', type: 'personal-pension', loanPence: 4200 }
	])(
		'should repay $loanPence pence of Plan 2 a month with a $relief pension',
		({ relief, type, loanPence }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 3_500_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
					pension: {
						type,
						relief,
						contribution: { kind: 'fixed', amountPence: 20_000, amountPeriod: 'monthly' }
					}
				})
			);
			expect(payslips.map(({ studentLoanPence }) => studentLoanPence)).toEqual(
				Array.from({ length: 12 }, () => loanPence)
			);
		}
	);

	// Worked by hand: £24,000 paid monthly, £2,000.00 a month, a penny past each limit on the
	// pension. A personal pension of £2,000.01 a month is a penny more than the pay; and net pay of
	// £1,923.85 a month leaves £76.15 of pay for tax, inside free pay, so no tax, but NI is still
	// (£2,000 − £1,048) × 8% = £76.16, so take-home is £2,000.00 − £1,923.85 − £76.16 = −£0.01
	it.for<{ row: string; pension: Pension; error: string }>([
		{
			row: 'a penny over the pay',
			pension: {
				type: 'personal-pension',
				relief: 'relief-at-source',
				contribution: { kind: 'fixed', amountPence: 200_001, amountPeriod: 'monthly' }
			},
			error: PENSION_OVER_PAY_MESSAGE
		},
		{
			row: 'a penny below nothing to take home',
			pension: {
				type: 'employer-scheme',
				relief: 'net-pay',
				contribution: { kind: 'fixed', amountPence: 192_385, amountPeriod: 'monthly' }
			},
			error: PENSION_OVER_TAKE_HOME_MESSAGE
		}
	])('should refuse a pension $row', ({ pension, error }) => {
		expect(
			runPayrollYear({
				yearlySalaryPence: 2_400_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension
			})
		).toEqual({ success: false, error });
	});

	// Worked by hand, on the same pay at each limit. A personal pension of £2,000.00 a month is all
	// of the pay, which is allowed: the worker pays £1,600.00 and HMRC £400.00, and relief at
	// source leaves pay for tax at £2,000.00, so month 1's tax is £2,000.00 − £1,048.26 = £951.74,
	// cut to £951, × 20% = £190.20, and take-home £2,000.00 − £1,600.00 − £190.20 − £76.16 =
	// £133.64. Net pay of £1,923.84 a month leaves £76.16 of pay for tax, inside free pay, so no
	// tax, and take-home £2,000.00 − £1,923.84 − £76.16 = £0.00, which is allowed
	it.for<{ row: string; pension: Pension; payslip: Partial<PayFigures> }>([
		{
			row: 'at the pay',
			pension: {
				type: 'personal-pension',
				relief: 'relief-at-source',
				contribution: { kind: 'fixed', amountPence: 200_000, amountPeriod: 'monthly' }
			},
			payslip: {
				pensionPence: 160_000,
				pensionTaxReliefPence: 40_000,
				incomeTaxPence: 19_020,
				nationalInsurancePence: 7616,
				takeHomePence: 13_364
			}
		},
		{
			row: 'at nothing to take home',
			pension: {
				type: 'employer-scheme',
				relief: 'net-pay',
				contribution: { kind: 'fixed', amountPence: 192_384, amountPeriod: 'monthly' }
			},
			payslip: {
				pensionPence: 192_384,
				incomeTaxPence: 0,
				nationalInsurancePence: 7616,
				takeHomePence: 0
			}
		}
	])('should accept a pension $row', ({ pension, payslip }) => {
		const { payslips } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 2_400_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension
			})
		);
		expect(payslips[0]).toMatchObject(payslip);
	});

	// The year's three rates hold no D2, so the payroll returns the message in place of the year.
	// The code is written out, since readTaxCode turns D2 away for such a year
	it('should return the message and no year for D2', () => {
		const taxCode: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 3,
			isCumulative: true,
			isWelsh: false,
			label: 'D2'
		};
		const payroll = runPayrollYear({
			yearlySalaryPence: 3_000_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2026_TO_2027,
			taxCode
		});
		expect(payroll).toEqual({ success: false, error: noSuchDCodeMessage(2, false) });
	});

	// Worked by hand, on a salary of £35,000, or £38,400 for Plans 1 and 2 and £36,000 for all
	// five, which pay £3,200.00 and £3,000.00 a month. Every payday repays the same, the extra one
	// included, against the ordinary threshold, and the year adds them up: Plans 1 and 2 give 12 ×
	// £86.00 = £1,032.00. Of several plans only the one with the lowest threshold that year runs,
	// with the postgraduate loan beside it: Plan 1 for Plans 1 and 2, GOV.UK's own example, Plan 5
	// for all five in 2026 to 2027, and Plan 1 for all five in 2024 to 2025
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		taxYear: TaxYear;
		paydayDate?: string;
		studentLoans: StudentLoans;
		paydays: number;
		payslipLoans: Pick<PayFigures, 'studentLoanPence' | 'postgraduateLoanPence'>;
		yearLoans: Pick<PayFigures, 'studentLoanPence' | 'postgraduateLoanPence'>;
	}>([
		{
			row: 'Plan 2 weekly from 6 April 2026',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			paydays: 53,
			payslipLoans: { studentLoanPence: 900, postgraduateLoanPence: 0 },
			yearLoans: { studentLoanPence: 47_700, postgraduateLoanPence: 0 }
		},
		{
			row: 'Plan 2 two-weekly from 6 April 2026',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'two-weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			paydays: 27,
			payslipLoans: { studentLoanPence: 1900, postgraduateLoanPence: 0 },
			yearLoans: { studentLoanPence: 51_300, postgraduateLoanPence: 0 }
		},
		{
			row: 'Plan 2 four-weekly from 6 April 2026',
			yearlySalaryPence: 3_500_000,
			payFrequency: 'four-weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06',
			studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
			paydays: 14,
			payslipLoans: { studentLoanPence: 3800, postgraduateLoanPence: 0 },
			yearLoans: { studentLoanPence: 53_200, postgraduateLoanPence: 0 }
		},
		{
			row: 'Plans 1 and 2 monthly',
			yearlySalaryPence: 3_840_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2026_TO_2027,
			studentLoans: { plans: ['plan-1', 'plan-2'], hasPostgraduateLoan: false },
			paydays: 12,
			payslipLoans: { studentLoanPence: 8600, postgraduateLoanPence: 0 },
			yearLoans: { studentLoanPence: 103_200, postgraduateLoanPence: 0 }
		},
		{
			row: 'all five in 2026 to 2027',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2026_TO_2027,
			studentLoans: { plans: ['plan-1', 'plan-2', 'plan-4', 'plan-5'], hasPostgraduateLoan: true },
			paydays: 12,
			payslipLoans: { studentLoanPence: 8200, postgraduateLoanPence: 7500 },
			yearLoans: { studentLoanPence: 98_400, postgraduateLoanPence: 90_000 }
		},
		{
			row: 'all five in 2024 to 2025',
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2024_TO_2025,
			studentLoans: { plans: ['plan-1', 'plan-2', 'plan-4', 'plan-5'], hasPostgraduateLoan: true },
			paydays: 12,
			payslipLoans: { studentLoanPence: 8200, postgraduateLoanPence: 7500 },
			yearLoans: { studentLoanPence: 98_400, postgraduateLoanPence: 90_000 }
		}
	])(
		'should repay the same loans on every payday for $row',
		({
			yearlySalaryPence,
			payFrequency,
			taxYear,
			paydayDate,
			studentLoans,
			paydays,
			payslipLoans,
			yearLoans
		}) => {
			const { payslips, extraPayslip, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency,
					taxYear,
					paydayDate,
					studentLoans
				})
			);
			const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
			// Only the two loan figures are matched, on as many payslips as the row gives
			expect({ payslips: everyPayslip, year }).toMatchObject({
				payslips: Array.from({ length: paydays }, () => payslipLoans),
				year: yearLoans
			});
		}
	);

	// Worked by hand: £36,000 paid monthly with all five boxes ticked. The loans of £82.00 and
	// £75.00 a month leave tax, NI and taxable pay as they are with no loan, £4,684.00, £1,873.92
	// and £23,420.88 in the year. Take-home pay is £36,000.00 less £4,684.00, £1,873.92, £984.00
	// and £900.00, £27,558.08
	it('should take both loans from take-home pay and leave tax as it is', () => {
		const { year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: { plans: ['plan-1', 'plan-2', 'plan-4', 'plan-5'], hasPostgraduateLoan: true }
			})
		);
		expect(year).toEqual({
			grossPayPence: 3_600_000,
			pensionPence: 0,
			incomeTaxPence: 468_400,
			nationalInsurancePence: 187_392,
			studentLoanPence: 98_400,
			postgraduateLoanPence: 90_000,
			takeHomePence: 2_755_808,
			pensionTaxReliefPence: 0,
			taxablePayPence: 2_342_088
		});
	});

	// Plan 5 has no figures in 2024 to 2025, so ticking it alone repays nothing on any payday
	it('should repay nothing for Plan 5 alone in 2024 to 2025', () => {
		const { year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2024_TO_2025,
				studentLoans: { plans: ['plan-5'], hasPostgraduateLoan: false }
			})
		);
		expect(year.studentLoanPence).toBe(0);
	});

	// Worked by hand: £36,000 paid monthly, £3,000.00 a month, with a £6,000 bonus on month 12, the
	// last ordinary payday. Month 12 pays £9,000.00 as one payment. Tax to date at month 11 is
	// £4,293.80, and at month 12 (£42,000.00 − £12,579.12, cut to £29,420) × 20% = £5,884.00, so
	// £1,590.20. NI is worked on month 12's pay alone: £251.28 up to the upper earnings limit and
	// (£9,000.00 − £4,189) × 2% = £96.22 above it, £347.50. Taxable pay is £9,000.00 less one
	// month's free pay of £1,048.26, £7,951.74
	it('should pay a bonus with month 12 as one payslip taxed on pay to date', () => {
		const { payslips } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				bonus: { amountPence: 600_000, paydayNumber: 12, isPensionable: false }
			})
		);
		expect(payslips[11]).toEqual({
			grossPayPence: 900_000,
			pensionPence: 0,
			incomeTaxPence: 159_020,
			nationalInsurancePence: 34_750,
			studentLoanPence: 0,
			postgraduateLoanPence: 0,
			takeHomePence: 706_230,
			taxablePayPence: 795_174,
			pensionTaxReliefPence: 0,
			paydayNumber: 12,
			taxPeriod: 12,
			isTaxHeldBack: false
		});
	});

	// The test above with the bonus on payday 1. Month 1's £9,000.00 less £1,048.26 of free pay is
	// £7,951.74, cut to £7,951, past the basic band to date of £3,141.6666, so £628.3333 + (£7,951
	// − £3,141.6666) × 40% = £2,552.0666, rounded down to £2,552.06. Later months take less while
	// their share of the bands catches up with pay to date, and the year takes the same £5,884.00
	it('should take less tax after a bonus on payday 1 and the same for the year', () => {
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				bonus: { amountPence: 600_000, paydayNumber: 1, isPensionable: false }
			})
		);
		expect({
			monthTaxPence: payslips.map(({ incomeTaxPence }) => incomeTaxPence),
			yearTaxPence: year.incomeTaxPence
		}).toEqual({
			monthTaxPence: [
				255_206, 15_247, 15_247, 15_206, 15_247, 38_047, 39_040, 39_020, 39_040, 39_040, 39_040,
				39_020
			],
			yearTaxPence: 588_400
		});
	});

	// Worked by hand: £24,000 paid monthly, £2,000.00 a month, with a bonus on payday 1. £2,190.26
	// takes taxable pay to date to £4,190.26 − £1,048.26 = £3,142.00, not above month 1's basic
	// band limit rounded up to £3,142, so £3,142 × 20% = £628.40. A penny more is above it, so
	// £628.3333 + (£3,142 − £3,141.6666) × 40% = £628.4666, rounded down to £628.46
	it.for<{ bonusPence: number; taxPence: number }>([
		{ bonusPence: 219_026, taxPence: 62_840 },
		{ bonusPence: 219_027, taxPence: 62_846 }
	])(
		'should take $taxPence pence in month 1 with a bonus of $bonusPence pence',
		({ bonusPence, taxPence }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 2_400_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: bonusPence, paydayNumber: 1, isPensionable: false }
				})
			);
			expect(payslips[0].incomeTaxPence).toBe(taxPence);
		}
	);

	// Worked by hand: a bonus on month 12 that takes the year's pay past £100,000 builds a lower
	// code, which every payday uses from month 1. £90,000 paid monthly with £10,000 is £100,000.00,
	// so 1257L, and the year takes £27,428.00. With £10,001 the allowance of £12,569.50 rounds up
	// to £12,570, so still 1257L; month 12's £100,001.00 less £12,579.12, cut to £87,421, takes
	// £7,540 + (£87,421 − £37,700) × 40% = £27,428.40. With £10,002 the allowance is £12,569, so
	// 1256T, and the year £27,432.80. £96,000 with £29,139 is £125,139.00, an allowance of £0.50
	// rounded up to £1: 1T, and the year £42,507.60. £29,140 leaves no allowance: 0T, and
	// £125,140.00 taxed to the top of the higher band, £42,516.00. A pound more is at 45%,
	// £42,516.45
	const TAPER_EDGES_WITH_A_BONUS: readonly {
		row: string;
		yearlySalaryPence: number;
		bonusPence: number;
		taxCodeLabel: string;
		yearTaxPence: number;
	}[] = [
		{
			row: 'at £100,000',
			yearlySalaryPence: 9_000_000,
			bonusPence: 1_000_000,
			taxCodeLabel: '1257L',
			yearTaxPence: 2_742_800
		},
		{
			row: 'a pound past £100,000',
			yearlySalaryPence: 9_000_000,
			bonusPence: 1_000_100,
			taxCodeLabel: '1257L',
			yearTaxPence: 2_742_840
		},
		{
			row: 'two pounds past £100,000',
			yearlySalaryPence: 9_000_000,
			bonusPence: 1_000_200,
			taxCodeLabel: '1256T',
			yearTaxPence: 2_743_280
		},
		{
			row: 'a pound below £125,140',
			yearlySalaryPence: 9_600_000,
			bonusPence: 2_913_900,
			taxCodeLabel: '1T',
			yearTaxPence: 4_250_760
		},
		{
			row: 'at £125,140',
			yearlySalaryPence: 9_600_000,
			bonusPence: 2_914_000,
			taxCodeLabel: '0T',
			yearTaxPence: 4_251_600
		},
		{
			row: 'a pound past £125,140',
			yearlySalaryPence: 9_600_000,
			bonusPence: 2_914_100,
			taxCodeLabel: '0T',
			yearTaxPence: 4_251_645
		}
	];

	it.for(TAPER_EDGES_WITH_A_BONUS)(
		'should build $taxCodeLabel from the year with the bonus in it, $row',
		({ yearlySalaryPence, bonusPence, taxCodeLabel }) => {
			const { taxCode } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
				})
			);
			expect(taxCode.label).toBe(taxCodeLabel);
		}
	);

	it.for(TAPER_EDGES_WITH_A_BONUS)(
		'should take $yearTaxPence pence in the year with the bonus in it, $row',
		({ yearlySalaryPence, bonusPence, yearTaxPence }) => {
			const { year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
				})
			);
			expect(year.incomeTaxPence).toBe(yearTaxPence);
		}
	);

	// The lower code changes month 1, before the bonus is paid. On 1257L month 1 takes £1,952.06.
	// On 1256T its free pay is £214.09 + 2 × £416.67 = £1,047.43, and £7,500.00 less it, cut to
	// £6,452, takes £628.3333 + (£6,452 − £3,141.6666) × 40% = £1,952.4666, so £1,952.46
	it.for<{ bonusPence: number; monthOneTaxPence: number }>([
		{ bonusPence: 1_000_000, monthOneTaxPence: 195_206 },
		{ bonusPence: 1_000_200, monthOneTaxPence: 195_246 }
	])(
		'should take $monthOneTaxPence pence in month 1 with $bonusPence pence on month 12',
		({ bonusPence, monthOneTaxPence }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 9_000_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
				})
			);
			expect(payslips[0].incomeTaxPence).toBe(monthOneTaxPence);
		}
	);

	// Worked by hand: £24,000 paid monthly, £2,000.00 a month, on Plan 2, with the bonus on month
	// 12, the only month past the month's threshold. In 2026 to 2027 (£2,448.75) a bonus of £459.86
	// leaves (£2,459.86 − £2,448.75) × 9% = £0.9999, which repays nothing, and £459.87 gives
	// £1.0008, so £1.00. A £500 bonus gives (£2,500.00 − £2,372.50) × 9% = £11.475, so £11.00, in
	// 2025 to 2026, and (£2,500.00 − £2,274.58) × 9% = £20.2878, so £20.00, in 2024 to 2025
	it.for<{ taxYear: TaxYear; bonusPence: number; monthTwelveLoanPence: number }>([
		{ taxYear: YEAR_2026_TO_2027, bonusPence: 45_986, monthTwelveLoanPence: 0 },
		{ taxYear: YEAR_2026_TO_2027, bonusPence: 45_987, monthTwelveLoanPence: 100 },
		{ taxYear: YEAR_2025_TO_2026, bonusPence: 50_000, monthTwelveLoanPence: 1100 },
		{ taxYear: YEAR_2024_TO_2025, bonusPence: 50_000, monthTwelveLoanPence: 2000 }
	])(
		'should repay $monthTwelveLoanPence pence in month 12 alone with a bonus of $bonusPence pence in $taxYear.label',
		({ taxYear, bonusPence, monthTwelveLoanPence }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 2_400_000,
					payFrequency: 'monthly',
					taxYear,
					studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable: false }
				})
			);
			expect(payslips.map(({ studentLoanPence }) => studentLoanPence)).toEqual([
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				0,
				monthTwelveLoanPence
			]);
		}
	);

	// Worked by hand: £30,000 paid monthly, £2,500.00 a month, on Plan 2, with a £5,000 bonus on
	// month 12. A normal month repays (£2,500.00 − £2,448.75) × 9% = £4.6125, so £4.00, and month
	// 12's £7,500.00 repays £5,051.25 × 9% = £454.6125, so £454.00. The year repays 11 × £4.00 +
	// £454.00 = £498.00
	it('should work the loan on the bonus payday alone', () => {
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: false },
				bonus: { amountPence: 500_000, paydayNumber: 12, isPensionable: false }
			})
		);
		expect({
			monthOneLoanPence: payslips[0].studentLoanPence,
			monthTwelveLoanPence: payslips[11].studentLoanPence,
			yearLoanPence: year.studentLoanPence
		}).toEqual({ monthOneLoanPence: 400, monthTwelveLoanPence: 45_400, yearLoanPence: 49_800 });
	});

	// Worked by hand: £36,000 paid monthly, £3,000.00 a month, with £6,000 on month 12 and 5% of
	// gross pay under net pay. Unticked, month 12's contribution is on the salary's £3,000.00
	// alone, £150.00, as in month 1; ticked, on all of its £9,000.00, £450.00. On qualifying
	// earnings the bonus counts either way: other months pay (£3,000.00 − £520) × 5% = £124.00, and
	// a £1,189 bonus takes month 12 to £4,189.00, the upper limit, so (£4,189 − £520) × 5% =
	// £183.45
	it.for<{
		row: string;
		base: 'gross-pay' | 'qualifying-earnings';
		bonusPence: number;
		isPensionable: boolean;
		monthOnePensionPence: number;
		monthTwelvePensionPence: number;
	}>([
		{
			row: 'gross pay, bonus not pensionable',
			base: 'gross-pay',
			bonusPence: 600_000,
			isPensionable: false,
			monthOnePensionPence: 15_000,
			monthTwelvePensionPence: 15_000
		},
		{
			row: 'gross pay, bonus pensionable',
			base: 'gross-pay',
			bonusPence: 600_000,
			isPensionable: true,
			monthOnePensionPence: 15_000,
			monthTwelvePensionPence: 45_000
		},
		{
			row: 'qualifying earnings, bonus not ticked',
			base: 'qualifying-earnings',
			bonusPence: 118_900,
			isPensionable: false,
			monthOnePensionPence: 12_400,
			monthTwelvePensionPence: 18_345
		},
		{
			row: 'qualifying earnings, bonus ticked',
			base: 'qualifying-earnings',
			bonusPence: 118_900,
			isPensionable: true,
			monthOnePensionPence: 12_400,
			monthTwelvePensionPence: 18_345
		}
	])(
		'should count the bonus in a 5% pension on $row',
		({ base, bonusPence, isPensionable, monthOnePensionPence, monthTwelvePensionPence }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 3_600_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension: {
						type: 'employer-scheme',
						relief: 'net-pay',
						contribution: { kind: 'percentage', rateBp: 500, base }
					},
					bonus: { amountPence: bonusPence, paydayNumber: 12, isPensionable }
				})
			);
			expect({
				monthOnePensionPence: payslips[0].pensionPence,
				monthTwelvePensionPence: payslips[11].pensionPence
			}).toEqual({ monthOnePensionPence, monthTwelvePensionPence });
		}
	);

	// Worked by hand: £90,000 paid monthly, £7,500.00 a month, with a £15,000 bonus on month 12 and
	// 5% of gross pay, so the year pays £105,000.00 and each month pays £375.00 into the pension.
	// Unticked, month 12's contribution is on its salary alone, and the year's contributions are 12
	// × £375.00 = £4,500.00; ticked, month 12 pays 5% of £22,500.00, £1,125.00, and the year's are
	// 11 × £375.00 + £1,125.00 = £5,250.00. Every contribution, the bonus payday's included, comes
	// off adjusted net income: £100,500.00 unticked and £99,750.00 ticked. Under net pay and salary
	// sacrifice net income is the same. Relief at source leaves net income at £105,000.00 and puts
	// the gross contributions into the year's relief at source sum
	it.for<{
		row: string;
		pension: Pension;
		isPensionable: boolean;
		netIncomePence: number;
		adjustedNetIncomePence: number;
		reliefAtSourceContributionsPence: number;
	}>([
		{
			row: 'net pay, bonus not pensionable',
			pension: { ...SALARY_SACRIFICE_5_GROSS, type: 'employer-scheme', relief: 'net-pay' },
			isPensionable: false,
			netIncomePence: 10_050_000,
			adjustedNetIncomePence: 10_050_000,
			reliefAtSourceContributionsPence: 0
		},
		{
			row: 'net pay, bonus pensionable',
			pension: { ...SALARY_SACRIFICE_5_GROSS, type: 'employer-scheme', relief: 'net-pay' },
			isPensionable: true,
			netIncomePence: 9_975_000,
			adjustedNetIncomePence: 9_975_000,
			reliefAtSourceContributionsPence: 0
		},
		{
			row: 'relief at source, bonus not pensionable',
			pension: { ...SALARY_SACRIFICE_5_GROSS, type: 'employer-scheme', relief: 'relief-at-source' },
			isPensionable: false,
			netIncomePence: 10_500_000,
			adjustedNetIncomePence: 10_050_000,
			reliefAtSourceContributionsPence: 450_000
		},
		{
			row: 'relief at source, bonus pensionable',
			pension: { ...SALARY_SACRIFICE_5_GROSS, type: 'employer-scheme', relief: 'relief-at-source' },
			isPensionable: true,
			netIncomePence: 10_500_000,
			adjustedNetIncomePence: 9_975_000,
			reliefAtSourceContributionsPence: 525_000
		},
		{
			row: 'salary sacrifice, bonus not pensionable',
			pension: SALARY_SACRIFICE_5_GROSS,
			isPensionable: false,
			netIncomePence: 10_050_000,
			adjustedNetIncomePence: 10_050_000,
			reliefAtSourceContributionsPence: 0
		},
		{
			row: 'salary sacrifice, bonus pensionable',
			pension: SALARY_SACRIFICE_5_GROSS,
			isPensionable: true,
			netIncomePence: 9_975_000,
			adjustedNetIncomePence: 9_975_000,
			reliefAtSourceContributionsPence: 0
		}
	])(
		'should count every payday contribution in the income and the relief at source sum for the year under $row',
		({
			pension,
			isPensionable,
			netIncomePence,
			adjustedNetIncomePence,
			reliefAtSourceContributionsPence
		}) => {
			const payroll = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 9_000_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension,
					bonus: { amountPence: 1_500_000, paydayNumber: 12, isPensionable }
				})
			);
			expect({
				income: payroll.income,
				reliefAtSourceContributionsPence: payroll.reliefAtSourceContributionsPence
			}).toEqual({
				income: { netIncomePence, adjustedNetIncomePence },
				reliefAtSourceContributionsPence
			});
		}
	);

	// Worked by hand, on the relief at source rows above: adjusted net income of £100,500.00
	// unticked takes £250 off the allowance, so 1232T, and £99,750.00 ticked leaves it whole, so
	// 1257L. Net income is £105,000.00 in both, which would take £2,500 off and give 1007T
	it.for<{ row: string; isPensionable: boolean; taxCodeLabel: string }>([
		{ row: 'bonus not pensionable', isPensionable: false, taxCodeLabel: '1232T' },
		{ row: 'bonus pensionable', isPensionable: true, taxCodeLabel: '1257L' }
	])(
		'should build $taxCodeLabel from the adjusted net income under relief at source, $row',
		({ isPensionable, taxCodeLabel }) => {
			const { taxCode } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 9_000_000,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension: {
						...SALARY_SACRIFICE_5_GROSS,
						type: 'employer-scheme',
						relief: 'relief-at-source'
					},
					bonus: { amountPence: 1_500_000, paydayNumber: 12, isPensionable }
				})
			);
			expect(taxCode.label).toBe(taxCodeLabel);
		}
	);

	// Worked by hand: £12,000 paid monthly, £1,000.00 a month, with a personal pension of £1,500.00
	// a month and a £5,000 bonus on month 12. Month 12's £6,000.00 covers the pension, but months 1
	// to 11 do not
	it('should refuse a pension more than any one payday pays, though the bonus payday covers it', () => {
		expect(
			runPayrollYear({
				yearlySalaryPence: 1_200_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: {
					type: 'personal-pension',
					relief: 'relief-at-source',
					contribution: { kind: 'fixed', amountPence: 150_000, amountPeriod: 'monthly' }
				},
				bonus: { amountPence: 500_000, paydayNumber: 12, isPensionable: false }
			})
		).toEqual({ success: false, error: PENSION_OVER_PAY_MESSAGE });
	});

	// Worked by hand: £5,200 paid weekly from Monday 6 April 2026, £100.00 a week, with the bonus
	// on the extra payday, Monday 5 April 2027. With £7,279.84 the year's pay is 53 × £100.00 +
	// £7,279.84 = £12,579.84, no more than 52 weeks of free pay, 52 × £241.92, so the extra payday
	// takes no tax and its taxable pay line shows £0.00 (CWG2 2026 to 2027 para 1.13.1). A penny
	// more fails that test, so the payday is taxed alone on the week 1 table: £7,379.85 less
	// £241.92 is £7,137.93, cut to £7,137, past both week 1 band limits, so £817.6153 + (£7,137 −
	// £2,406.5384) × 45% = £2,946.3230, £2,946.32. NI either way is £58.00 up to the weekly upper
	// earnings limit and (£7,379.84 − £967) × 2% = £128.2568 above it, or (£7,379.85 − £967) × 2% =
	// £128.257, each £128.26
	it.for<{ bonusPence: number; extraPayslip: Partial<Payslip>; yearTaxPence: number }>([
		{
			bonusPence: 727_984,
			extraPayslip: {
				grossPayPence: 737_984,
				incomeTaxPence: 0,
				taxablePayPence: 0,
				nationalInsurancePence: 18_626,
				paydayNumber: 53,
				taxPeriod: 53
			},
			yearTaxPence: 0
		},
		{
			bonusPence: 727_985,
			extraPayslip: {
				grossPayPence: 737_985,
				incomeTaxPence: 294_632,
				taxablePayPence: 713_793,
				nationalInsurancePence: 18_626,
				paydayNumber: 53,
				taxPeriod: 53
			},
			yearTaxPence: 294_632
		}
	])(
		'should run the extra payday test with a bonus of $bonusPence pence on it',
		({ bonusPence, extraPayslip, yearTaxPence }) => {
			const payroll = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 520_000,
					payFrequency: 'weekly',
					taxYear: YEAR_2026_TO_2027,
					paydayDate: '2026-04-06',
					bonus: { amountPence: bonusPence, paydayNumber: 53, isPensionable: false }
				})
			);
			expect({
				extraPayslip: payroll.extraPayslip,
				yearTaxPence: payroll.year.incomeTaxPence
			}).toMatchObject({ extraPayslip, yearTaxPence });
		}
	);

	// Worked by hand: £30,000 paid two-weekly from Monday 6 April 2026, £1,153.85 a payday, on Plan
	// 2 and the postgraduate loan, with a £3,000 bonus on the extra payday, payday 27, week 54, on
	// Monday 5 April 2027, which pays £4,153.85. The year pays 27 × £1,153.85 + £3,000 =
	// £34,153.95, more than 26 × £483.84 of free pay, so the payday is taxed alone on the week 2
	// table. £4,153.85 − £483.84 = £3,670.01, cut to £3,670, is past the basic band to date of
	// £37,700 × 2 ÷ 52 = £1,450, whose tax is £7,540 × 2 ÷ 52 = £290, so £290 + (£3,670 − £1,450) ×
	// 40% = £1,178.00. NI and both loans use the ordinary two-weekly figures. NI is (£1,934 − £484)
	// × 8% = £116.00 and (£4,153.85 − £1,934) × 2% = £44.397, rounded to £44.40, £160.40 in all.
	// Plan 2's threshold is £29,385 ÷ 26 = £1,130.19, so £3,023.66 × 9% = £272.1294, £272.00; the
	// postgraduate loan's is £21,000 ÷ 26 = £807.69, so £3,346.16 × 6% = £200.7696, £200.00. That
	// leaves £2,343.45 of take-home pay
	it('should take NI and both loans on the extra payday with the bonus, on ordinary figures', () => {
		const { extraPayslip } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_000_000,
				payFrequency: 'two-weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
				bonus: { amountPence: 300_000, paydayNumber: 27, isPensionable: false }
			})
		);
		expect(extraPayslip).toMatchObject({
			grossPayPence: 415_385,
			incomeTaxPence: 117_800,
			nationalInsurancePence: 16_040,
			studentLoanPence: 27_200,
			postgraduateLoanPence: 20_000,
			takeHomePence: 234_345,
			taxablePayPence: 367_001,
			paydayNumber: 27,
			taxPeriod: 54,
			date: '2027-04-05'
		});
	});

	// £35,000 paid weekly from Monday 6 April 2026, £673.08 a week, with a £5,000 bonus on week 52,
	// the last ordinary payday
	const WEEK_52_BONUS: PayrollInput = {
		yearlySalaryPence: 3_500_000,
		payFrequency: 'weekly',
		taxYear: YEAR_2026_TO_2027,
		paydayDate: '2026-04-06',
		bonus: { amountPence: 500_000, paydayNumber: 52, isPensionable: false }
	};

	// Worked by hand: week 52 takes (£40,000.16 − £12,579.84, cut to £27,420) × 20% = £5,484.00
	// less £4,397.80 to week 51, £1,086.20
	it('should pay the bonus with week 52 and tax it on pay to date', () => {
		const { payslips } = mustSucceed(runPayrollYear(WEEK_52_BONUS));
		expect(payslips[51].incomeTaxPence).toBe(108_620);
	});

	// Worked by hand: the extra payday after a bonus on week 52 is taxed alone as with no bonus,
	// (£673.08 − £241.92, cut to £431) × 20% = £86.20
	it('should tax the extra payday alone after a bonus on week 52', () => {
		const { extraPayslip } = mustSucceed(runPayrollYear(WEEK_52_BONUS));
		expect(extraPayslip?.incomeTaxPence).toBe(8620);
	});

	// Worked by hand: 1257L M1 at £36,000 paid monthly with £6,000 on month 12. Every month is
	// taxed as month 1: £3,000.00 less £1,048.26, cut to £1,951, × 20% = £390.20, and month 12 as
	// month 1 with the bonus on payday 1, £2,552.06, with no catch-up later. The year takes 11 ×
	// £390.20 + £2,552.06 = £6,844.26, against £5,884.00 on 1257L
	it('should tax the bonus payday alone on 1257L M1', () => {
		const taxCode = must(mustSucceed(readTaxCode('1257L M1', [YEAR_2026_TO_2027], false)));
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode,
				bonus: { amountPence: 600_000, paydayNumber: 12, isPensionable: false }
			})
		);
		expect({
			monthOneTaxPence: payslips[0].incomeTaxPence,
			monthTwelveTaxPence: payslips[11].incomeTaxPence,
			yearTaxPence: year.incomeTaxPence
		}).toEqual({ monthOneTaxPence: 39_020, monthTwelveTaxPence: 255_206, yearTaxPence: 684_426 });
	});

	// Worked by hand: £15.60 a year paid weekly, £0.30 a week, with £130,000 on week 52. The year's
	// £130,015.60 leaves no allowance, so 0T. Week 4's pay to date of £1.20, cut to £1, owes £0.20
	// against a limit of half of £0.30, £0.15, so £0.05 is held back and week 5 collects it. The
	// same happens in each week where pay to date reaches a new whole pound, 15 weeks in all. Week
	// 52 owes £42,516 + (£130,015 − £125,140) × 45% = £44,709.75 to date less the £3.00 taken,
	// £44,706.75, under its limit of £65,000.15, so nothing is held back
	it('should hold back tax in 15 weeks before a large bonus on week 52', () => {
		const { payslips } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 1560,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				bonus: { amountPence: 13_000_000, paydayNumber: 52, isPensionable: false }
			})
		);
		expect({
			heldBackWeeks: payslips
				.filter(({ isTaxHeldBack }) => isTaxHeldBack)
				.map(({ taxPeriod }) => taxPeriod),
			firstFiveWeeksTaxPence: payslips.slice(0, 5).map(({ incomeTaxPence }) => incomeTaxPence),
			weekFiftyTwoTaxPence: payslips[51].incomeTaxPence
		}).toEqual({
			heldBackWeeks: [4, 7, 10, 14, 17, 20, 24, 27, 30, 34, 37, 40, 44, 47, 50],
			firstFiveWeeksTaxPence: [0, 0, 0, 15, 5],
			weekFiftyTwoTaxPence: 4_470_675
		});
	});

	// Worked by hand: the cap of £10,000,000.00 is on the salary, the overtime of the ordinary
	// paydays and the bonus. £9,000,000.00 with £1,000,000.00 is at the cap and runs, and so is
	// £9,000,000.00 with £83,333.33 of overtime a month, 12 × £83,333.33 = £999,999.96, and a bonus
	// of £0.04. The check leaves out the extra payday, so £10,000,000.00 paid four-weekly from
	// Monday 6 April 2026 runs, though its 14 paydays of £769,230.77 pay £10,769,230.78.
	// £9,000,000.00 weekly from the same date with £19,230.76 of overtime a week, paid as entered,
	// checks £9,000,000.00 + 52 × £19,230.76 = £9,999,999.52 and runs, where counting week 53 would
	// give £10,019,230.28. Its 53 paydays of £173,076.92 (£9,000,000.00 ÷ 52 = £173,076.923) +
	// £19,230.76 = £192,307.68 pay £10,192,307.04
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		bonus?: Bonus;
		overtime?: Overtime;
		yearGrossPayPence: number;
	}>([
		{
			row: 'a salary and bonus at the cap',
			yearlySalaryPence: 900_000_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 100_000_000, paydayNumber: 12, isPensionable: false },
			yearGrossPayPence: 1_000_000_000
		},
		{
			row: 'a salary, overtime and bonus at the cap',
			yearlySalaryPence: 900_000_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 4, paydayNumber: 12, isPensionable: false },
			overtime: {
				kind: 'lump-sum',
				amountPence: 8_333_333,
				amountPeriod: 'monthly',
				isPensionable: false
			},
			yearGrossPayPence: 1_000_000_000
		},
		{
			row: 'the cap paid four-weekly with week 56',
			yearlySalaryPence: 1_000_000_000,
			payFrequency: 'four-weekly',
			paydayDate: '2026-04-06',
			yearGrossPayPence: 1_076_923_078
		},
		{
			row: "a salary and overtime paid weekly, week 53's overtime left out of the check",
			yearlySalaryPence: 900_000_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			overtime: {
				kind: 'lump-sum',
				amountPence: 1_923_076,
				amountPeriod: 'weekly',
				isPensionable: false
			},
			yearGrossPayPence: 1_019_230_704
		}
	])(
		'should run $row',
		({ yearlySalaryPence, payFrequency, paydayDate, bonus, overtime, yearGrossPayPence }) => {
			expect(
				mustSucceed(
					runPayrollYear({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate,
						bonus,
						overtime
					})
				).year.grossPayPence
			).toBe(yearGrossPayPence);
		}
	);

	// Worked by hand: £9,000,000.00 with a bonus of £1,000,000.01 comes to £10,000,000.01, a penny
	// over the cap, and so does £9,000,000.00 with £999,999.96 of overtime and a bonus of £0.05, so
	// nothing runs. Two rates of 744 hours a month at 10 times on £10,000,000.00 for 0.01 hours a
	// week pay £286,153,846,153.85 of overtime a month (overtime.test.ts), far over the cap; and
	// £9,000,000.00 weekly with £19,230.77 of overtime a week checks £9,000,000.00 + 52 ×
	// £19,230.77 = £10,000,000.04, over the cap
	it.for<{
		row: string;
		yearlySalaryPence: number;
		payFrequency: PayFrequency;
		paydayDate?: string;
		bonus?: Bonus;
		overtime?: Overtime;
	}>([
		{
			row: 'a salary and bonus',
			yearlySalaryPence: 900_000_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 100_000_001, paydayNumber: 12, isPensionable: false }
		},
		{
			row: 'a salary, overtime and bonus',
			yearlySalaryPence: 900_000_000,
			payFrequency: 'monthly',
			bonus: { amountPence: 5, paydayNumber: 12, isPensionable: false },
			overtime: {
				kind: 'lump-sum',
				amountPence: 8_333_333,
				amountPeriod: 'monthly',
				isPensionable: false
			}
		},
		{
			row: 'overtime by hours at the limits of the fields',
			yearlySalaryPence: 1_000_000_000,
			payFrequency: 'monthly',
			overtime: {
				kind: 'hours',
				lines: [
					{ hoursPerMonthHundredths: 74_400, multipleHundredths: 1000 },
					{ hoursPerMonthHundredths: 74_400, multipleHundredths: 1000 }
				],
				hourlyRate: { payPence: 1_000_000_000, hoursHundredths: 52 },
				isPensionable: false
			}
		},
		{
			row: 'a salary and overtime paid weekly with week 53',
			yearlySalaryPence: 900_000_000,
			payFrequency: 'weekly',
			paydayDate: '2026-04-06',
			overtime: {
				kind: 'lump-sum',
				amountPence: 1_923_077,
				amountPeriod: 'weekly',
				isPensionable: false
			}
		}
	])(
		'should return the message and no year for $row over the cap',
		({ yearlySalaryPence, payFrequency, paydayDate, bonus, overtime }) => {
			expect(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency,
					taxYear: YEAR_2026_TO_2027,
					paydayDate,
					bonus,
					overtime
				})
			).toEqual({ success: false, error: payCapMessage('£10,000,000.00') });
		}
	);

	// Worked by hand: £36,000 paid monthly for 37.5 hours a week, with 10 hours a month at 1.5
	// times and 4 at 2 times, pays £424.62 of overtime every month. Month 1 pays £3,424.62 and
	// takes (£3,424.62 − £1,048.26, cut to £2,376) × 20% = £475.20 and NI of (£3,424.62 − £1,048) ×
	// 8% = £190.1296, so £190.13. The year pays £41,095.44 and takes £5,703.20
	it('should pay overtime by hours with every month', () => {
		const { payslips, year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				overtime: {
					kind: 'hours',
					lines: [
						{ hoursPerMonthHundredths: 1000, multipleHundredths: 150 },
						{ hoursPerMonthHundredths: 400, multipleHundredths: 200 }
					],
					hourlyRate: { payPence: 3_600_000, hoursHundredths: 195_000 },
					isPensionable: false
				}
			})
		);
		expect({
			monthOneGrossPayPence: payslips[0].grossPayPence,
			monthOneTaxPence: payslips[0].incomeTaxPence,
			monthOneNationalInsurancePence: payslips[0].nationalInsurancePence,
			monthTwelveGrossPayPence: payslips[11].grossPayPence,
			yearGrossPayPence: year.grossPayPence,
			yearTaxPence: year.incomeTaxPence
		}).toEqual({
			monthOneGrossPayPence: 342_462,
			monthOneTaxPence: 47_520,
			monthOneNationalInsurancePence: 19_013,
			monthTwelveGrossPayPence: 342_462,
			yearGrossPayPence: 4_109_544,
			yearTaxPence: 570_320
		});
	});

	// Worked by hand: £35,000 paid weekly from Monday 6 April 2026 with no bonus and £100 a week of
	// overtime as a set amount. Every payday, week 53 included, pays £773.08. Week 53 is taxed
	// alone, (£773.08 − £241.92, cut to £531) × 20% = £106.20, with NI of (£773.08 − £242) × 8% =
	// £42.4864, so £42.49. The year pays 53 × £773.08 = £40,973.24 and takes £5,630.20
	it('should pay overtime with the extra payday too', () => {
		const { payslips, extraPayslip, year } = mustSucceed(
			runPayrollYear({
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
			weekOneGrossPayPence: payslips[0].grossPayPence,
			weekFiftyTwoGrossPayPence: payslips[51].grossPayPence,
			extraGrossPayPence: extraPayslip?.grossPayPence,
			extraTaxPence: extraPayslip?.incomeTaxPence,
			extraNationalInsurancePence: extraPayslip?.nationalInsurancePence,
			yearGrossPayPence: year.grossPayPence,
			yearTaxPence: year.incomeTaxPence
		}).toEqual({
			weekOneGrossPayPence: 77_308,
			weekFiftyTwoGrossPayPence: 77_308,
			extraGrossPayPence: 77_308,
			extraTaxPence: 10_620,
			extraNationalInsurancePence: 4249,
			yearGrossPayPence: 4_097_324,
			yearTaxPence: 563_020
		});
	});

	// Worked by hand: £36,000 paid monthly, £3,000.00 a month, with £100 of overtime a month and 5%
	// under net pay. On gross pay, unticked, each month pays 5% of the salary's £3,000.00, £150.00;
	// ticked, 5% of £3,100.00, £155.00. On qualifying earnings the overtime counts either way:
	// (£3,100.00 − £520) × 5% = £129.00
	it.for<{
		row: string;
		base: 'gross-pay' | 'qualifying-earnings';
		isPensionable: boolean;
		pensionPence: number;
	}>([
		{
			row: 'gross pay, overtime not pensionable',
			base: 'gross-pay',
			isPensionable: false,
			pensionPence: 15_000
		},
		{
			row: 'gross pay, overtime pensionable',
			base: 'gross-pay',
			isPensionable: true,
			pensionPence: 15_500
		},
		{
			row: 'qualifying earnings, overtime not ticked',
			base: 'qualifying-earnings',
			isPensionable: false,
			pensionPence: 12_900
		},
		{
			row: 'qualifying earnings, overtime ticked',
			base: 'qualifying-earnings',
			isPensionable: true,
			pensionPence: 12_900
		}
	])('should count overtime in a 5% pension on $row', ({ base, isPensionable, pensionPence }) => {
		const { payslips } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: {
					type: 'employer-scheme',
					relief: 'net-pay',
					contribution: { kind: 'percentage', rateBp: 500, base }
				},
				overtime: { kind: 'lump-sum', amountPence: 10_000, amountPeriod: 'monthly', isPensionable }
			})
		);
		expect([...new Set(payslips.map((payslip) => payslip.pensionPence))]).toEqual([pensionPence]);
	});

	// Over salaries from £0 to £200,000 in steps of £1,000.03, which land on odd pence, at each pay
	// frequency with and without an extra payday, with no option, with Plan 2 and the postgraduate
	// loan, with K100, BR, NT and 1257L M1 typed, with a 5% pension by each relief method, one of
	// them beside both loans, with a £5,000 bonus on payday 1, and with £100 a month of overtime.
	// Every run succeeds, since 5% leaves pay to spare. On every payslip and the year, take-home
	// pay is gross pay less the pension, tax, NI and both loans to the penny, and no figure is
	// below 0 but tax on a cumulative code, which can be a refund. HMRC's part is 0 but under
	// relief at source. Tax above 0 is never more than half that payday's pay for tax, which is
	// gross pay less the pension line but under relief at source. A payslip with no pay shows £0 in
	// every figure, except K100's taxable pay, which is one period's additional pay, and the
	// paydays after the bonus, which can give back tax taken on it
	it('should hold every invariant across a sweep of salaries and options', () => {
		const cycles: { payFrequency: PayFrequency; paydayDate?: string }[] = [
			{ payFrequency: 'monthly' },
			{ payFrequency: 'weekly' },
			{ payFrequency: 'weekly', paydayDate: '2026-04-06' },
			{ payFrequency: 'two-weekly' },
			{ payFrequency: 'two-weekly', paydayDate: '2026-04-06' },
			{ payFrequency: 'four-weekly' },
			{ payFrequency: 'four-weekly', paydayDate: '2026-04-06' }
		];
		const bothLoans: StudentLoans = { plans: ['plan-2'], hasPostgraduateLoan: true };
		const optionSets: {
			name: string;
			options: Pick<PayrollInput, 'taxCode' | 'studentLoans' | 'pension' | 'bonus' | 'overtime'>;
		}[] = [
			{ name: 'no option', options: {} },
			{ name: 'Plan 2 and the postgraduate loan', options: { studentLoans: bothLoans } },
			...['K100', 'BR', 'NT', '1257L M1'].map((text) => ({
				name: text,
				options: { taxCode: must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], false))) }
			})),
			{ name: 'net pay', options: { pension: AUTOMATIC_ENROLMENT_5_NET_PAY } },
			{
				name: 'relief at source',
				options: {
					pension: {
						...EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
						contribution: { kind: 'percentage', rateBp: 500, base: 'gross-pay' }
					}
				}
			},
			{
				name: 'salary sacrifice and both loans',
				options: { pension: SALARY_SACRIFICE_5_GROSS, studentLoans: bothLoans }
			},
			{
				name: 'a £5,000 bonus on payday 1',
				options: { bonus: { amountPence: 500_000, paydayNumber: 1, isPensionable: false } }
			},
			{
				name: '£100 a month of overtime',
				options: {
					overtime: {
						kind: 'lump-sum',
						amountPence: 10_000,
						amountPeriod: 'monthly',
						isPensionable: false
					}
				}
			}
		];
		const failures: string[] = [];
		for (const { payFrequency, paydayDate } of cycles) {
			for (const { name, options } of optionSets) {
				for (
					let yearlySalaryPence = 0;
					yearlySalaryPence <= 20_000_000;
					yearlySalaryPence += 100_003
				) {
					const where = `${payFrequency} ${String(paydayDate)} ${name} ${String(yearlySalaryPence)}`;
					const payroll = runPayrollYear({
						yearlySalaryPence,
						payFrequency,
						taxYear: YEAR_2026_TO_2027,
						paydayDate,
						...options
					});
					if (!payroll.success) {
						failures.push(`${where}: ${payroll.error}`);
						continue;
					}
					const { payslips, extraPayslip, year, taxCode } = payroll.data;
					const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
					const isReliefAtSource = options.pension?.relief === 'relief-at-source';
					for (const figures of [...everyPayslip, year]) {
						const {
							grossPayPence,
							pensionPence,
							incomeTaxPence,
							nationalInsurancePence,
							studentLoanPence,
							postgraduateLoanPence,
							takeHomePence,
							taxablePayPence,
							pensionTaxReliefPence
						} = figures;
						const deductionsPence =
							pensionPence +
							incomeTaxPence +
							nationalInsurancePence +
							studentLoanPence +
							postgraduateLoanPence;
						if (takeHomePence !== grossPayPence - deductionsPence) {
							failures.push(`${where}: take-home pay is not gross pay less its deductions`);
						}
						const lowestPence = Math.min(
							grossPayPence,
							pensionPence,
							nationalInsurancePence,
							studentLoanPence,
							postgraduateLoanPence,
							takeHomePence,
							taxablePayPence,
							pensionTaxReliefPence,
							taxCode.isCumulative ? 0 : incomeTaxPence
						);
						if (lowestPence < 0) {
							failures.push(`${where}: a figure is below 0`);
						}
						if (!isReliefAtSource && pensionTaxReliefPence !== 0) {
							failures.push(`${where}: HMRC adds to a pension that is not relief at source`);
						}
					}
					for (const payslip of everyPayslip) {
						const payForTaxPence = isReliefAtSource
							? payslip.grossPayPence
							: payslip.grossPayPence - payslip.pensionPence;
						if (2 * payslip.incomeTaxPence > payForTaxPence && payslip.incomeTaxPence > 0) {
							failures.push(`${where}: tax is more than half a payday's pay for tax`);
						}
						const figuresWithNoPay = [
							payslip.pensionPence,
							payslip.pensionTaxReliefPence,
							payslip.incomeTaxPence,
							payslip.nationalInsurancePence,
							payslip.studentLoanPence,
							payslip.postgraduateLoanPence,
							payslip.takeHomePence,
							taxCode.kind === 'k' ? 0 : payslip.taxablePayPence
						];
						if (
							payslip.grossPayPence === 0 &&
							options.bonus === undefined &&
							figuresWithNoPay.some((pence) => pence !== 0)
						) {
							failures.push(`${where}: a payslip with no pay shows a figure`);
						}
					}
				}
			}
		}
		expect(failures).toEqual([]);
	});
});

describe('runPayrollYear for a Scottish taxpayer', () => {
	// Worked by paragraphs 4.3 and 4.4 of the PAYE specification on the Scottish figures of its
	// Appendix B, with a code built from the pay. The allowance and its taper are the UK's, so
	// the codes are those outside Scotland with S in front.
	// £36,000 paid monthly on S1257L leaves £1,951.74 a month after £1,048.26 of free pay. Month
	// 1's basic limit is £1,413 with £279.2941 of tax: £279.2941 + £538 × 21% = £392.27. Month 2
	// has £3,903.48 to date, the limit at £2,826 and £558.5883: £558.5883 + £1,077 × 21% =
	// £784.75, so £392.48. Month 12 has £23,420.88 to date: £3,351.53 + (£23,420 less £16,956) ×
	// 21% = £4,708.97.
	// £110,000 paid monthly, £9,166.67, tapers the allowance to £7,570, so S757T with £631.59 of
	// free pay, which leaves £8,535.08. Month 1's higher limit is £5,202.50 with £1,623.5041:
	// £1,623.5041 + (£8,535 less £5,202.50) × 45% = £3,123.12. Month 12 has £102,420.96 to date:
	// £19,482.05 + (£102,420 less £62,430) × 45% = £37,477.55.
	// £130,000 paid monthly, £10,833.33, has no allowance left, so S0T. Month 1's advanced limit
	// is £10,428.3333 with £3,975.1291: £3,975.1291 + (£10,833 less £10,428.3333) × 48% =
	// £4,169.36. Month 12 has £129,999.96 to date: £47,701.55 + (£129,999 less £125,140) × 48% =
	// £50,033.87
	it.for<{
		yearlySalaryPence: number;
		label: string;
		firstMonthsTaxPence: number[];
		yearTaxPence: number;
	}>([
		{
			yearlySalaryPence: 3_600_000,
			label: 'S1257L',
			firstMonthsTaxPence: [39_227, 39_248],
			yearTaxPence: 470_897
		},
		{
			yearlySalaryPence: 11_000_000,
			label: 'S757T',
			firstMonthsTaxPence: [312_312],
			yearTaxPence: 3_747_755
		},
		{
			yearlySalaryPence: 13_000_000,
			label: 'S0T',
			firstMonthsTaxPence: [416_936],
			yearTaxPence: 5_003_387
		}
	])(
		'should build $label and take $yearTaxPence pence a year on $yearlySalaryPence pence',
		({ yearlySalaryPence, label, firstMonthsTaxPence, yearTaxPence }) => {
			const { taxCode, payslips, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					isScottish: true
				})
			);
			expect(taxCode.label).toBe(label);
			expect(
				payslips.slice(0, firstMonthsTaxPence.length).map(({ incomeTaxPence }) => incomeTaxPence)
			).toEqual(firstMonthsTaxPence);
			expect(year.incomeTaxPence).toBe(yearTaxPence);
		}
	);

	// National Insurance has one table for the whole UK (GOV.UK's "Rates and thresholds for
	// employers 2026 to 2027"), so £36,000 takes the £156.16 a month it takes outside Scotland,
	// where the year's tax is £23,420 × 20% = £4,684.00
	it('should change the income tax and nothing else', () => {
		const input: PayrollInput = {
			yearlySalaryPence: 3_600_000,
			payFrequency: 'monthly',
			taxYear: YEAR_2026_TO_2027
		};
		const restOfUk = mustSucceed(runPayrollYear(input)).year;
		const scottish = mustSucceed(runPayrollYear({ ...input, isScottish: true })).year;
		expect(restOfUk.incomeTaxPence).toBe(468_400);
		expect(scottish).toEqual({
			...restOfUk,
			incomeTaxPence: 470_897,
			takeHomePence: restOfUk.takeHomePence - 2497
		});
		expect(scottish.nationalInsurancePence).toBe(12 * 15_616);
	});

	// Typed Scottish codes at £24,006 a year paid monthly, £2,000.50 a month. SBR takes the
	// Scottish basic rate of 20% on pay to date cut to whole pounds, as BR does above, and not
	// the starter rate. SD0 M1 to SD3 M1 take 21%, 42%, 45% and 48% of £2,000: £420.00, £840.00,
	// £900.00 and £960.00, under the limit of £1,000.25. S1257L M1 leaves £952.24, past the
	// starter limit of £331: £62.8108 + (£952 less £330.5833) × 20% = £187.09. SK100 M1 adds
	// £84.09, making £2,084.59, past the basic limit of £1,413: £279.2941 + £671 × 21% = £420.20
	it.for<{ text: string; monthTaxPence: number[]; yearTaxPence: number }>([
		{
			text: 'SBR',
			monthTaxPence: [
				40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000, 40_020, 40_000,
				40_020
			],
			yearTaxPence: 480_120
		},
		{
			text: 'SD0 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 42_000),
			yearTaxPence: 504_000
		},
		{
			text: 'SD1 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 84_000),
			yearTaxPence: 1_008_000
		},
		{
			text: 'SD2 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 90_000),
			yearTaxPence: 1_080_000
		},
		{
			text: 'SD3 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 96_000),
			yearTaxPence: 1_152_000
		},
		{
			text: 'S1257L M1',
			monthTaxPence: Array.from({ length: 12 }, () => 18_709),
			yearTaxPence: 224_508
		},
		{
			text: 'SK100 M1',
			monthTaxPence: Array.from({ length: 12 }, () => 42_020),
			yearTaxPence: 504_240
		}
	])(
		'should take $yearTaxPence pence a year on $text at £2,000.50 a month',
		({ text, monthTaxPence, yearTaxPence }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], true)));
			const { payslips, year } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence: 2_400_600,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					taxCode,
					isScottish: true
				})
			);
			expect(payslips.map(({ incomeTaxPence }) => incomeTaxPence)).toEqual(monthTaxPence);
			expect(year.incomeTaxPence).toBe(yearTaxPence);
		}
	);

	// A Scottish taxpayer on the emergency code, which has no S, so the payroll works it on the
	// rest-of-UK bands (paragraphs 4.3.4 and 12.1 of HMRC's Specification for PAYE Tax Table
	// Routines v24.0, read 11 December 2026). £36,000 paid monthly, £3,000.00 a month. Month 1's
	// free pay on 1257 is £1,048.26, which leaves £1,951.74, below the basic rate's limit of
	// £37,700 ÷ 12 = £3,141.67: £1,951 × 20% = £390.20 on every payday, £4,682.40 a year. The
	// Scottish bands would take £392.27, as on S1257L above: £279.2941 + (£1,951 less £1,413) ×
	// 21%
	it.for<{ text: string }>([{ text: '1257L M1' }, { text: '1257L X' }])(
		'should take £390.20 a month on the rest-of-UK bands on $text for a Scottish taxpayer',
		({ text }) => {
			const taxCode = must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], true)));
			const input: PayrollInput = {
				yearlySalaryPence: 3_600_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode
			};
			const scottish = mustSucceed(runPayrollYear({ ...input, isScottish: true }));
			expect(scottish.payslips.map(({ incomeTaxPence }) => incomeTaxPence)).toEqual(
				Array.from({ length: 12 }, () => 39_020)
			);
			expect(scottish.year.incomeTaxPence).toBe(468_240);
			expect(scottish).toEqual(mustSucceed(runPayrollYear(input)));
		}
	);

	// The year's six Scottish rates hold no SD4, so the payroll returns the message in place of
	// the year. The code is written out, since readTaxCode turns SD4 away for such a year
	it('should return the message and no year for SD4', () => {
		const taxCode: TaxCode = {
			kind: 'flat-rate',
			bandIndex: 6,
			isCumulative: true,
			isWelsh: false,
			label: 'SD4'
		};
		expect(
			runPayrollYear({
				yearlySalaryPence: 3_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				taxCode,
				isScottish: true
			})
		).toEqual({ success: false, error: noSuchDCodeMessage(4, true) });
	});

	// £35,000 weekly from Monday 6 April 2026, £673.08 a payday, so the extra payday is Monday 5
	// April 2027, taxed alone on the week 1 table, whose Scottish limits are £76.2884, £326.0769
	// and £597.9230 with £14.4948, £64.4525 and £121.5401 of tax. The built S1257L, and S1257L
	// W1, leave £431.16: £64.4525 + (£431 less £326.0769) × 21% = £86.48. SK100 adds £19.41,
	// making £692.49: £121.5401 + (£692 less £597.9230) × 42% = £161.05. SBR: £673 × 20% =
	// £134.60. On the built code weeks 1 to 52 leave £22,420.32 to date, £3,351.53 + (£22,420
	// less £16,956) × 21% = £4,498.97, so the year is £4,585.45
	it.for<{ row: string; text?: string; extraTaxPence: number }>([
		{ row: 'the built code', extraTaxPence: 8648 },
		{ row: 'S1257L W1', text: 'S1257L W1', extraTaxPence: 8648 },
		{ row: 'SK100', text: 'SK100', extraTaxPence: 16_105 },
		{ row: 'SBR', text: 'SBR', extraTaxPence: 13_460 }
	])('should take $extraTaxPence pence on the extra payday on $row', ({ text, extraTaxPence }) => {
		const taxCode =
			text === undefined
				? undefined
				: must(mustSucceed(readTaxCode(text, [YEAR_2026_TO_2027], true)));
		const { extraPayslip } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				taxCode,
				isScottish: true
			})
		);
		expect(extraPayslip?.incomeTaxPence).toBe(extraTaxPence);
	});

	it('should take £4,585.45 in a year with an extra payday on the built code', () => {
		const { year } = mustSucceed(
			runPayrollYear({
				yearlySalaryPence: 3_500_000,
				payFrequency: 'weekly',
				taxYear: YEAR_2026_TO_2027,
				paydayDate: '2026-04-06',
				isScottish: true
			})
		);
		expect(year.incomeTaxPence).toBe(458_545);
	});

	// Relief at source of 10% of gross pay. The scheme claims the Scottish basic rate of 20% for
	// every Scottish taxpayer (Finance Act 2004, section 192(1A); HMRC's Pensions Tax Manual,
	// PTM044220, read 11 December 2026). £15,000 paid monthly, £1,250.00, leaves £201.74 of
	// taxable pay, all at the starter rate, £201 × 19% = £38.19, and HMRC still adds £25.00 to
	// the £100.00 the worker pays. £36,000 pays the intermediate rate, and HMRC adds £60.00 to
	// £240.00
	it.for<{ yearlySalaryPence: number; payslip: Partial<PayFigures> }>([
		{
			yearlySalaryPence: 1_500_000,
			payslip: { incomeTaxPence: 3819, pensionPence: 10_000, pensionTaxReliefPence: 2500 }
		},
		{
			yearlySalaryPence: 3_600_000,
			payslip: { incomeTaxPence: 39_227, pensionPence: 24_000, pensionTaxReliefPence: 6000 }
		}
	])(
		'should add 20% under relief at source on $yearlySalaryPence pence a year',
		({ yearlySalaryPence, payslip }) => {
			const { payslips } = mustSucceed(
				runPayrollYear({
					yearlySalaryPence,
					payFrequency: 'monthly',
					taxYear: YEAR_2026_TO_2027,
					pension: EMPLOYER_SCHEME_10_RELIEF_AT_SOURCE,
					isScottish: true
				})
			);
			expect(payslips[0]).toMatchObject(payslip);
		}
	);
});

describe('runPayrollYear for a pension', () => {
	// A pension paid through PAYE: £30,000 paid monthly on BR, with Plan 2 ticked
	const PENSION_INCOME: PayrollInput = {
		yearlySalaryPence: 3_000_000,
		payFrequency: 'monthly',
		taxYear: YEAR_2026_TO_2027,
		taxCode: must(mustSucceed(readTaxCode('BR', [YEAR_2026_TO_2027], false))),
		studentLoans: { plans: ['plan-2'], hasPostgraduateLoan: true },
		isPensionIncome: true
	};

	// £2,500.00 a month × 20% = £500.00 of tax, and a pension is not earnings for NI, so it takes
	// no NI and no loan: take-home £2,000.00 a month, £24,000.00 for the year
	it('should take tax and no NI or loan', () => {
		const { payslips, year } = mustSucceed(runPayrollYear(PENSION_INCOME));
		expect(payslips[0]).toMatchObject({
			grossPayPence: 250_000,
			incomeTaxPence: 50_000,
			nationalInsurancePence: 0,
			studentLoanPence: 0,
			postgraduateLoanPence: 0,
			takeHomePence: 200_000
		});
		expect(year).toMatchObject({
			incomeTaxPence: 600_000,
			nationalInsurancePence: 0,
			studentLoanPence: 0,
			postgraduateLoanPence: 0,
			takeHomePence: 2_400_000
		});
	});

	it('should count none of a pension as earnings for NI', () => {
		const { earningsForNationalInsurancePence } = mustSucceed(runPayrollYear(PENSION_INCOME));
		expect(earningsForNationalInsurancePence).toBe(0);
	});

	it('should count the whole pension as income', () => {
		const { income } = mustSucceed(runPayrollYear(PENSION_INCOME));
		expect(income).toEqual({ netIncomePence: 3_000_000, adjustedNetIncomePence: 3_000_000 });
	});
});

describe('incomeForYear', () => {
	// £110,000 paid monthly is £9,166.67 a month, £110,000.04 a year, and 10% of gross pay is
	// £916.67 a month, £11,000.04 a year. Relief at source leaves pay for tax whole, so net income
	// is £110,000.04, and adjusted net income leaves out the gross contribution: £99,000.00. A net
	// pay contribution comes off both: £99,000.00
	it.for<{ row: string; relief: 'relief-at-source' | 'net-pay'; netIncomePence: number }>([
		{ row: 'relief at source', relief: 'relief-at-source', netIncomePence: 11_000_004 },
		{ row: 'net pay', relief: 'net-pay', netIncomePence: 9_900_000 }
	])(`should give the year's incomes by $row with no tax run`, ({ relief, netIncomePence }) => {
		expect(
			incomeForYear({
				yearlySalaryPence: 11_000_000,
				payFrequency: 'monthly',
				taxYear: YEAR_2026_TO_2027,
				pension: {
					type: 'employer-scheme',
					relief,
					contribution: { kind: 'percentage', rateBp: 1000, base: 'gross-pay' }
				}
			})
		).toEqual({
			success: true,
			data: { netIncomePence, adjustedNetIncomePence: 9_900_000 }
		});
	});

	// The same incomes as the payroll year's, the extra payday included: £35,000 paid weekly from
	// Monday 6 April 2026, £673.08 on each of 53 paydays, £35,673.24
	it('should count the extra payday, as the payroll year does', () => {
		const input: PayrollInput = {
			yearlySalaryPence: 3_500_000,
			payFrequency: 'weekly',
			taxYear: YEAR_2026_TO_2027,
			paydayDate: '2026-04-06'
		};
		expect(incomeForYear(input)).toEqual({
			success: true,
			data: { netIncomePence: 3_567_324, adjustedNetIncomePence: 3_567_324 }
		});
		expect(mustSucceed(runPayrollYear(input)).income).toEqual({
			netIncomePence: 3_567_324,
			adjustedNetIncomePence: 3_567_324
		});
	});

	// The payroll year's first two refusals, which come before any tax: the cap, a penny over
	// £10,000,000.00, and a pension of £2,500.00 a month on £2,000.00 of pay
	it.for<{ row: string; input: Omit<PayrollInput, 'taxYear'>; error: string }>([
		{
			row: 'the cap',
			input: { yearlySalaryPence: 1_000_000_001, payFrequency: 'monthly' },
			error: payCapMessage('£10,000,000.00')
		},
		{
			row: 'a pension over the pay',
			input: {
				yearlySalaryPence: 2_400_000,
				payFrequency: 'monthly',
				pension: {
					type: 'personal-pension',
					relief: 'relief-at-source',
					contribution: { kind: 'fixed', amountPence: 250_000, amountPeriod: 'monthly' }
				}
			},
			error: PENSION_OVER_PAY_MESSAGE
		}
	])('should return the message for $row', ({ input, error }) => {
		expect(incomeForYear({ ...input, taxYear: YEAR_2026_TO_2027 })).toEqual({
			success: false,
			error
		});
	});
});

describe('sumPayFigures', () => {
	// Worked by hand: each figure added up on its own, a refund of tax included
	it('should add up each figure', () => {
		const first: PayFigures = {
			grossPayPence: 250_000,
			pensionPence: 12_500,
			incomeTaxPence: 29_160,
			nationalInsurancePence: 11_616,
			studentLoanPence: 400,
			postgraduateLoanPence: 1500,
			takeHomePence: 194_824,
			taxablePayPence: 145_174,
			pensionTaxReliefPence: 3125
		};
		const second: PayFigures = {
			grossPayPence: 66_667,
			pensionPence: 0,
			incomeTaxPence: -2000,
			nationalInsurancePence: 0,
			studentLoanPence: 0,
			postgraduateLoanPence: 0,
			takeHomePence: 68_667,
			taxablePayPence: 66_667,
			pensionTaxReliefPence: 0
		};
		expect(sumPayFigures([first, second])).toEqual({
			grossPayPence: 316_667,
			pensionPence: 12_500,
			incomeTaxPence: 27_160,
			nationalInsurancePence: 11_616,
			studentLoanPence: 400,
			postgraduateLoanPence: 1500,
			takeHomePence: 263_491,
			taxablePayPence: 211_841,
			pensionTaxReliefPence: 3125
		});
	});
});
