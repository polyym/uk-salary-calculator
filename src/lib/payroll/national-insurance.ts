import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
import {
	FULL_RATE_BP,
	NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH,
	TENTHS_PER_PENNY
} from '#lib/constants.ts';

/**
 * Works out employee Class 1 National Insurance on category letter A for one payday, from
 * that payday's earnings alone, as section 5 step 7 of HMRC's NI guidance for software
 * developers 2026 to 2027 v1.1 sets out. Earnings above the primary threshold, up to and
 * including the upper earnings limit, pay the main rate, and earnings above the limit pay
 * the additional rate. Each part is rounded on its own, and the total is not rounded
 * again. The extra payday, week 53, 54 or 56, takes its ordinary pay frequency, since a
 * shorter last period counts as a full one (Social Security (Contributions) Regulations
 * 2001, regulation 3(2)).
 * @param earningsPence - The payday's earnings for NI, never cut to whole pounds
 * @returns Whole pence, and 0 for earnings at or below the primary threshold
 */
export function employeeNationalInsurancePence(
	earningsPence: number,
	payFrequency: PayFrequency,
	taxYear: Pick<
		TaxYear,
		| 'nationalInsuranceThresholds'
		| 'nationalInsuranceMainRateBp'
		| 'nationalInsuranceAdditionalRateBp'
	>
): number {
	const { primaryThresholdPence, upperEarningsLimitPence } =
		taxYear.nationalInsuranceThresholds[payFrequency];
	const mainBandPence = Math.max(
		0,
		Math.min(earningsPence, upperEarningsLimitPence) - primaryThresholdPence
	);
	const additionalBandPence = Math.max(0, earningsPence - upperEarningsLimitPence);
	return (
		nationalInsuranceOnBandPence(mainBandPence, taxYear.nationalInsuranceMainRateBp) +
		nationalInsuranceOnBandPence(additionalBandPence, taxYear.nationalInsuranceAdditionalRateBp)
	);
}

/**
 * Charges one rate on one band of a payday's earnings, rounded to the penny as section
 * 4.2 of HMRC's NI guidance for software developers 2026 to 2027 v1.1 sets out: the
 * tenth of a penny alone decides, and later digits are ignored.
 * @returns Whole pence, and 0 for an empty band
 */
function nationalInsuranceOnBandPence(bandPence: number, rateBp: number): number {
	const tenths = Math.floor((bandPence * rateBp * TENTHS_PER_PENNY) / FULL_RATE_BP);
	const wholePence = Math.floor(tenths / TENTHS_PER_PENNY);
	if (tenths % TENTHS_PER_PENNY >= NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH) {
		return wholePence + 1;
	}
	return wholePence;
}
