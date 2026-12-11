import type { PayFrequency } from '#lib/tax-years.ts';
import { describe, expect, it } from 'vitest';
import { employeeNationalInsurancePence } from './national-insurance.ts';

// Letter A's thresholds and rates, the same in 2024 to 2025, 2025 to 2026 and 2026 to
// 2027: table 9.2 and Appendix 1 of HMRC's NI guidance for software developers 2026 to
// 2027 v1.1, and Appendix 2 para 2.2 and Appendix 1 of the 2024 to 2025 v2.0 and 2025 to
// 2026 v1.1 editions, read 2 December 2026. Written out so that these tests do not change
// when the year's data does
const LETTER_A_FIGURES = {
	nationalInsuranceThresholds: {
		weekly: { primaryThresholdPence: 24_200, upperEarningsLimitPence: 96_700 },
		'two-weekly': { primaryThresholdPence: 48_400, upperEarningsLimitPence: 193_400 },
		'four-weekly': { primaryThresholdPence: 96_700, upperEarningsLimitPence: 386_700 },
		monthly: { primaryThresholdPence: 104_800, upperEarningsLimitPence: 418_900 }
	},
	nationalInsuranceMainRateBp: 800,
	nationalInsuranceAdditionalRateBp: 200
};

describe('employeeNationalInsurancePence', () => {
	// Appendix 2 of HMRC's NI guidance for software developers 2024 to 2025 v2.0, 2025 to
	// 2026 v1.1 and 2026 to 2027 v1.1, read 2 December 2026. Examples 2, 4, 7 and 8 carry
	// the same earnings and employee figures in all three; Example 1's earnings are each
	// year's lower earnings limit plus 53p. CWG2 2026 to 2027, paragraph 3.9.2, example 1,
	// read 2 December 2026. Letters F, H and M charge the employee letter A's rates
	// (GOV.UK's "National Insurance rates and categories", read 1 December 2026)
	it.for<{
		source: string;
		years: string;
		payFrequency: PayFrequency;
		earningsPence: number;
		nationalInsurancePence: number;
	}>([
		{
			source: 'Appendix 2 Example 1',
			years: '2024 to 2025',
			payFrequency: 'weekly',
			earningsPence: 12_353,
			nationalInsurancePence: 0
		},
		{
			source: 'Appendix 2 Example 1',
			years: '2025 to 2026',
			payFrequency: 'weekly',
			earningsPence: 12_553,
			nationalInsurancePence: 0
		},
		{
			source: 'Appendix 2 Example 1',
			years: '2026 to 2027',
			payFrequency: 'weekly',
			earningsPence: 12_953,
			nationalInsurancePence: 0
		},
		{
			source: 'Appendix 2 Example 2, letter A',
			years: 'each year',
			payFrequency: 'weekly',
			earningsPence: 100_000,
			nationalInsurancePence: 5866
		},
		{
			source: 'Appendix 2 Example 4, letter M',
			years: 'each year',
			payFrequency: 'weekly',
			earningsPence: 100_400,
			nationalInsurancePence: 5874
		},
		{
			source: 'Appendix 2 Example 7, letter H',
			years: 'each year',
			payFrequency: 'weekly',
			earningsPence: 25_000,
			nationalInsurancePence: 64
		},
		{
			source: 'Appendix 2 Example 8, letter F',
			years: 'each year',
			payFrequency: 'monthly',
			earningsPence: 500_000,
			nationalInsurancePence: 26_750
		},
		{
			source: 'CWG2 paragraph 3.9.2 example 1, letter H',
			years: '2026 to 2027',
			payFrequency: 'monthly',
			earningsPence: 180_000,
			nationalInsurancePence: 6016
		}
	])(
		'should take $nationalInsurancePence pence on $earningsPence pence as $source does for $years',
		({ payFrequency, earningsPence, nationalInsurancePence }) => {
			expect(employeeNationalInsurancePence(earningsPence, payFrequency, LETTER_A_FIGURES)).toBe(
				nationalInsurancePence
			);
		}
	);

	it.for<{ payFrequency: PayFrequency; earningsPence: number; nationalInsurancePence: number }>([
		// Worked by section 4.2 of the 2026 to 2027 guidance at each primary threshold. 1p
		// over is £0.0008 at 8%, and 7p over is £0.0056, whose third decimal place, 5,
		// rounds down. Regulation 12(1) of the Social Security (Contributions) Regulations
		// 2001 would make that £0.01; the app follows HMRC. 8p over is £0.0064, which
		// rounds up
		{ payFrequency: 'weekly', earningsPence: 24_200, nationalInsurancePence: 0 },
		{ payFrequency: 'weekly', earningsPence: 24_201, nationalInsurancePence: 0 },
		{ payFrequency: 'weekly', earningsPence: 24_207, nationalInsurancePence: 0 },
		{ payFrequency: 'weekly', earningsPence: 24_208, nationalInsurancePence: 1 },
		{ payFrequency: 'two-weekly', earningsPence: 48_400, nationalInsurancePence: 0 },
		{ payFrequency: 'two-weekly', earningsPence: 48_401, nationalInsurancePence: 0 },
		{ payFrequency: 'two-weekly', earningsPence: 48_407, nationalInsurancePence: 0 },
		{ payFrequency: 'two-weekly', earningsPence: 48_408, nationalInsurancePence: 1 },
		{ payFrequency: 'four-weekly', earningsPence: 96_700, nationalInsurancePence: 0 },
		{ payFrequency: 'four-weekly', earningsPence: 96_701, nationalInsurancePence: 0 },
		{ payFrequency: 'four-weekly', earningsPence: 96_707, nationalInsurancePence: 0 },
		{ payFrequency: 'four-weekly', earningsPence: 96_708, nationalInsurancePence: 1 },
		{ payFrequency: 'monthly', earningsPence: 104_800, nationalInsurancePence: 0 },
		{ payFrequency: 'monthly', earningsPence: 104_801, nationalInsurancePence: 0 },
		{ payFrequency: 'monthly', earningsPence: 104_807, nationalInsurancePence: 0 },
		{ payFrequency: 'monthly', earningsPence: 104_808, nationalInsurancePence: 1 },
		// At each upper earnings limit the main band is £725, £1,450, £2,900 or £3,141 at 8%,
		// and 1p more adds £0.0002 at 2%, which rounds down. 29p more adds £0.0058, whose 5
		// rounds down, and 30p adds £0.006, which rounds up
		{ payFrequency: 'weekly', earningsPence: 96_700, nationalInsurancePence: 5800 },
		{ payFrequency: 'weekly', earningsPence: 96_701, nationalInsurancePence: 5800 },
		{ payFrequency: 'weekly', earningsPence: 96_729, nationalInsurancePence: 5800 },
		{ payFrequency: 'weekly', earningsPence: 96_730, nationalInsurancePence: 5801 },
		{ payFrequency: 'two-weekly', earningsPence: 193_400, nationalInsurancePence: 11_600 },
		{ payFrequency: 'two-weekly', earningsPence: 193_401, nationalInsurancePence: 11_600 },
		{ payFrequency: 'four-weekly', earningsPence: 386_700, nationalInsurancePence: 23_200 },
		{ payFrequency: 'four-weekly', earningsPence: 386_701, nationalInsurancePence: 23_200 },
		{ payFrequency: 'monthly', earningsPence: 418_900, nationalInsurancePence: 25_128 },
		{ payFrequency: 'monthly', earningsPence: 418_901, nationalInsurancePence: 25_128 },
		// A bonus payday's NI is worked on its earnings alone, so a bonus row is a row of one
		// payday, and the monthly rows above at £1,048.00, £1,048.08, £4,189.00 and £4,189.01 stand
		// for bonus months too. £600 paid in one week takes (£600 − £242) × 8% = £28.64, against
		// £4.64 on £300 (CWG2 2026 to 2027 paragraph 1.12)
		{ payFrequency: 'weekly', earningsPence: 60_000, nationalInsurancePence: 2864 },
		{ payFrequency: 'weekly', earningsPence: 30_000, nationalInsurancePence: 464 }
	])(
		'should take $nationalInsurancePence pence on $earningsPence pence of $payFrequency pay',
		({ payFrequency, earningsPence, nationalInsurancePence }) => {
			expect(employeeNationalInsurancePence(earningsPence, payFrequency, LETTER_A_FIGURES)).toBe(
				nationalInsurancePence
			);
		}
	);

	// Made-up figures, unlike the years offered, so that a hard-coded threshold or rate
	// fails: £100 and £500 a week at 10% and 5%. £600 takes £400 × 10% = £40 and £100 × 5% = £5
	it('should charge the thresholds and rates it is given', () => {
		const madeUpFigures = {
			nationalInsuranceThresholds: {
				...LETTER_A_FIGURES.nationalInsuranceThresholds,
				weekly: { primaryThresholdPence: 10_000, upperEarningsLimitPence: 50_000 }
			},
			nationalInsuranceMainRateBp: 1000,
			nationalInsuranceAdditionalRateBp: 500
		};
		expect(employeeNationalInsurancePence(60_000, 'weekly', madeUpFigures)).toBe(4500);
	});
});
