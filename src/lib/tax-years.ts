/** Names how often someone is paid; HMRC publishes NI thresholds for each. */
export type PayFrequency = 'weekly' | 'two-weekly' | 'four-weekly' | 'monthly';

export type AmountPeriod = 'yearly' | PayFrequency;

/** Names the undergraduate student loan plans a payroll can repay, as HMRC numbers them. */
export type StudentLoanPlan = 'plan-1' | 'plan-2' | 'plan-4' | 'plan-5';

/** Describes one income tax band as a limit of a year's taxable pay after allowances. */
export interface TaxBand {
	/** The top of the band, included in it; the last band has none */
	readonly upToPence?: number;
	readonly rateBp: number;
}

interface NationalInsuranceThresholds {
	readonly primaryThresholdPence: number;
	readonly upperEarningsLimitPence: number;
}

export interface StudentLoanFigures {
	/** HMRC's annual repayment threshold, called yearly as the salary is */
	readonly yearlyThresholdPence: number;
	readonly rateBp: number;
}

interface StudentLoanPlanFigures extends StudentLoanFigures {
	readonly plan: StudentLoanPlan;
}

/** Holds the automatic enrolment figures for a year or for one pay frequency. */
export interface PensionThresholds {
	/** Pay up to and including it gives no qualifying earnings */
	readonly qualifyingEarningsLowerLimitPence: number;
	/** An employer must automatically enrol a worker paid more than it */
	readonly earningsTriggerPence: number;
	/** Pay above it gives no more qualifying earnings */
	readonly qualifyingEarningsUpperLimitPence: number;
}

/** Holds one tax year's figures, copied as HMRC publishes them. */
export interface TaxYear {
	/** The calendar year in which the tax year's 6 April falls */
	readonly startYear: number;
	/** The year as GOV.UK writes it, such as "2026 to 2027" */
	readonly label: string;
	/** The allowance for the whole tax year, before any taper */
	readonly personalAllowancePence: number;
	/**
	 * The income limit for the personal allowance: the adjusted net income above
	 * which the allowance is withdrawn
	 */
	readonly taperThresholdPence: number;
	/**
	 * The bands outside Scotland, lowest first. Appendix A of the PAYE specification
	 * also lists a 10% band of width £0, which is left out.
	 */
	readonly restOfUkBands: readonly TaxBand[];
	/**
	 * The bands for a Scottish taxpayer, lowest first: the starter, basic, intermediate, higher,
	 * advanced and top rates of Appendix B of the PAYE specification
	 */
	readonly scottishBands: readonly TaxBand[];
	/** HMRC's published figures for each pay frequency, never the annual figures divided */
	readonly nationalInsuranceThresholds: Readonly<Record<PayFrequency, NationalInsuranceThresholds>>;
	/** The employee rate above the primary threshold, up to and including the upper earnings limit */
	readonly nationalInsuranceMainRateBp: number;
	/** The employee rate above the upper earnings limit */
	readonly nationalInsuranceAdditionalRateBp: number;
	/** No payslip uses it, since each payday's NI is worked against its own pay frequency's figure */
	readonly yearlyUpperEarningsLimitPence: number;
	/**
	 * The yearly pay up to which an employer pays no NI for an employee under 21. The apprentice
	 * upper secondary threshold, for apprentices under 25, is the same figure in each year offered;
	 * a year in which the two differ needs a field for each
	 */
	readonly yearlyUpperSecondaryThresholdPence: number;
	/**
	 * The undergraduate plans that repay in the year, in any order. A plan with no repayments
	 * in the year, as Plan 5 before 2026 to 2027, is left out rather than stored as £0
	 */
	readonly studentLoanPlans: readonly StudentLoanPlanFigures[];
	readonly postgraduateLoan: StudentLoanFigures;
	/**
	 * The automatic enrolment figures for a year and for each pay frequency, as the Pensions
	 * Regulator publishes them. Those for a pay frequency are the rounded figures of article 3 of
	 * SI 2021/314, which apply in place of the yearly figures divided (Pensions Act 2008, section
	 * 15A)
	 */
	readonly pensionThresholds: Readonly<Record<AmountPeriod, PensionThresholds>>;
	/**
	 * The least share of qualifying earnings that the worker and the employer together pay into an
	 * automatic enrolment pension
	 */
	readonly minimumTotalPensionContributionBp: number;
	/** The least share of qualifying earnings that the employer pays, as part of the total */
	readonly minimumEmployerPensionContributionBp: number;
}

/**
 * The first and the latest day on which a figure in `TAX_YEARS` was read from its source, as the
 * comments beside the figures record. The About page shows them, so change them with those
 * comments.
 */
export const RATES_FIRST_CHECKED_DATE = '1 December 2026';
export const RATES_LAST_CHECKED_DATE = '11 December 2026';

const LABEL_LIST_FORMAT = new Intl.ListFormat('en-GB');

/**
 * Lists the tax years the calculators offer, newest first. Each year is stored in
 * full, even where its figures equal the year before.
 */
export const TAX_YEARS: readonly TaxYear[] = [
	// GOV.UK's "Rates and thresholds for employers 2026 to 2027" and "Income Tax rates
	// and allowances for current and previous tax years", table 9.2 of HMRC's NI
	// guidance for software developers 2026 to 2027 v1.1, and Appendix A of the
	// Specification for PAYE Tax Table Routines v24.0, read 1 and 2 December 2026
	{
		startYear: 2026,
		label: '2026 to 2027',
		personalAllowancePence: 1_257_000,
		taperThresholdPence: 10_000_000,
		restOfUkBands: [
			{ upToPence: 3_770_000, rateBp: 2000 },
			{ upToPence: 12_514_000, rateBp: 4000 },
			{ rateBp: 4500 }
		],
		// GOV.UK's "Rates and thresholds for employers 2026 to 2027", Appendix B of the
		// Specification for PAYE Tax Table Routines v24.0, and the Scottish Rate Resolution for
		// 2026 to 2027, motion S6M-20844 of the Scottish Parliament, agreed 19 February 2026, read
		// 11 December 2026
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
		// The annual Class 1 NI upper earnings limit on GOV.UK's "Rates and thresholds for
		// employers 2026 to 2027", read 4 December 2026
		yearlyUpperEarningsLimitPence: 5_027_000,
		// The annual upper secondary threshold (under 21) and apprentice upper secondary
		// threshold (apprentice under 25) on the same page, read 9 December 2026
		yearlyUpperSecondaryThresholdPence: 5_027_000,
		// Sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April 2026",
		// read 4 December 2026
		studentLoanPlans: [
			{ plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
			{ plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
			{ plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
			{ plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
		],
		postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
		// The Pensions Regulator's "Automatic enrolment earnings thresholds" for 2026 to 2027, and
		// article 3 of SI 2021/314, read 4 December 2026. The yearly figures are those of
		// sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9 December 2026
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
	},
	// GOV.UK's "Rates and thresholds for employers 2025 to 2026" and "Income Tax rates
	// and allowances for current and previous tax years", Appendix 2 para 2.2 of HMRC's
	// NI guidance for software developers 2025 to 2026 v1.1, and Appendix A of the
	// Specification for PAYE Tax Table Routines v24.0, read 1 and 2 December 2026
	{
		startYear: 2025,
		label: '2025 to 2026',
		personalAllowancePence: 1_257_000,
		taperThresholdPence: 10_000_000,
		restOfUkBands: [
			{ upToPence: 3_770_000, rateBp: 2000 },
			{ upToPence: 12_514_000, rateBp: 4000 },
			{ rateBp: 4500 }
		],
		// GOV.UK's "Rates and thresholds for employers 2025 to 2026", Appendix B of the
		// Specification for PAYE Tax Table Routines v24.0, and the Scottish Rate Resolution for
		// 2025 to 2026, motion S6M-16531 of the Scottish Parliament, agreed 20 February 2025, read
		// 11 December 2026
		scottishBands: [
			{ upToPence: 282_700, rateBp: 1900 },
			{ upToPence: 1_492_100, rateBp: 2000 },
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
		// The annual Class 1 NI upper earnings limit on GOV.UK's "Rates and thresholds for
		// employers 2025 to 2026", read 4 December 2026
		yearlyUpperEarningsLimitPence: 5_027_000,
		// The annual upper secondary threshold (under 21) and apprentice upper secondary
		// threshold (apprentice under 25) on the same page, read 9 December 2026
		yearlyUpperSecondaryThresholdPence: 5_027_000,
		// Sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April 2025",
		// and the Student Loans Company's "Previous annual repayment thresholds", read 4
		// December 2026. Plan 5 repayments began on 6 April 2026
		studentLoanPlans: [
			{ plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
			{ plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
			{ plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
		],
		postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
		// The Pensions Regulator's "Automatic enrolment earnings thresholds" for 2025 to 2026, and
		// article 3 of SI 2021/314, read 4 December 2026. The yearly figures are those of
		// sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9 December 2026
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
	},
	// GOV.UK's "Rates and thresholds for employers 2024 to 2025" and "Income Tax rates
	// and allowances for current and previous tax years", Appendix 2 para 2.2 of HMRC's
	// NI guidance for software developers 2024 to 2025 v2.0, and Appendix A of the
	// Specification for PAYE Tax Table Routines v24.0, read 1 and 2 December 2026
	{
		startYear: 2024,
		label: '2024 to 2025',
		personalAllowancePence: 1_257_000,
		taperThresholdPence: 10_000_000,
		restOfUkBands: [
			{ upToPence: 3_770_000, rateBp: 2000 },
			{ upToPence: 12_514_000, rateBp: 4000 },
			{ rateBp: 4500 }
		],
		// GOV.UK's "Rates and thresholds for employers 2024 to 2025", Appendix B of the
		// Specification for PAYE Tax Table Routines v24.0, and the Scottish Rate Resolution for
		// 2024 to 2025, motion S6M-12252 of the Scottish Parliament, agreed 22 February 2024, read
		// 11 December 2026
		scottishBands: [
			{ upToPence: 230_600, rateBp: 1900 },
			{ upToPence: 1_399_100, rateBp: 2000 },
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
		// The annual Class 1 NI upper earnings limit on GOV.UK's "Rates and thresholds for
		// employers 2024 to 2025", read 4 December 2026
		yearlyUpperEarningsLimitPence: 5_027_000,
		// The annual upper secondary threshold (under 21) and apprentice upper secondary
		// threshold (apprentice under 25) on the same page, read 9 December 2026
		yearlyUpperSecondaryThresholdPence: 5_027_000,
		// Sections 4.1 and 4.2 of HMRC's "Collection of student loans from 6 April 2024",
		// and the Student Loans Company's "Previous annual repayment thresholds", read 4
		// December 2026. Plan 5 repayments began on 6 April 2026
		studentLoanPlans: [
			{ plan: 'plan-1', yearlyThresholdPence: 2_499_000, rateBp: 900 },
			{ plan: 'plan-2', yearlyThresholdPence: 2_729_500, rateBp: 900 },
			{ plan: 'plan-4', yearlyThresholdPence: 3_139_500, rateBp: 900 }
		],
		postgraduateLoan: { yearlyThresholdPence: 2_100_000, rateBp: 600 },
		// The Pensions Regulator's "Automatic enrolment earnings thresholds" for 2024 to 2025, and
		// article 3 of SI 2021/314, read 4 December 2026. The yearly figures are those of
		// sections 3(1)(c) and 13(1) of the Pensions Act 2008, read 9 December 2026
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
	}
];

/**
 * Gives a tax year in the short form that a page's title uses, such as "2026/27" where the
 * label is "2026 to 2027".
 */
export function shortTaxYearLabel({ startYear }: Pick<TaxYear, 'startYear'>): string {
	return `${String(startYear)}/${String(startYear + 1).slice(-2)}`;
}

/**
 * Lists tax years by their labels in a sentence, oldest first, as a reader counts years: "2025
 * to 2026 and 2026 to 2027".
 * @param taxYears - The years, newest first, as `TAX_YEARS` lists them
 */
export function listTaxYearLabels(taxYears: readonly Pick<TaxYear, 'label'>[]): string {
	return LABEL_LIST_FORMAT.format(taxYears.map(({ label }) => label).toReversed());
}

/**
 * Gives the address of GOV.UK's "Rates and thresholds for employers" for a tax year. GOV.UK
 * names each year's page after the year, as "2026-to-2027".
 */
export function employerRatesUrl({ label }: Pick<TaxYear, 'label'>): string {
	return `https://www.gov.uk/guidance/rates-and-thresholds-for-employers-${label.replaceAll(' ', '-')}`;
}

/**
 * Picks the year's income tax bands for where someone pays income tax: the Scottish bands for a
 * Scottish taxpayer, and the bands outside Scotland for everyone else.
 * @returns The bands as limits of a year's taxable pay, lowest first
 */
export function incomeTaxBands(
	taxYear: Pick<TaxYear, 'restOfUkBands' | 'scottishBands'>,
	isScottish: boolean
): readonly TaxBand[] {
	return isScottish ? taxYear.scottishBands : taxYear.restOfUkBands;
}
