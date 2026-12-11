import type { PayFrequency, StudentLoanFigures, TaxYear } from '#lib/tax-years.ts';
import type { StudentLoans } from './student-loans.ts';
import { describe, expect, it } from 'vitest';
import {
	isLoanRefundPossible,
	isPlan5BeforeRepayments,
	loanDeductionPence,
	studentLoanFigures
} from './student-loans.ts';

// The stored loan figures: HMRC's "Collection of student loans from 6 April" 2024, 2025 and 2026,
// sections 4.1 and 4.2, and the Student Loans Company's "Previous annual repayment thresholds",
// read 4 December 2026. Written out so that these tests do not change when the years' data does.
// Plan 5 has no figures before 2026 to 2027
const LOANS: Readonly<
	Record<string, Readonly<Record<string, TaxYear['studentLoanPlans'][number]>>>
> = {
	'2024 to 2025': {
		'Plan 1': { plan: 'plan-1', yearlyThresholdPence: 2_499_000, rateBp: 900 },
		'Plan 2': { plan: 'plan-2', yearlyThresholdPence: 2_729_500, rateBp: 900 },
		'Plan 4': { plan: 'plan-4', yearlyThresholdPence: 3_139_500, rateBp: 900 }
	},
	'2025 to 2026': {
		'Plan 1': { plan: 'plan-1', yearlyThresholdPence: 2_606_500, rateBp: 900 },
		'Plan 2': { plan: 'plan-2', yearlyThresholdPence: 2_847_000, rateBp: 900 },
		'Plan 4': { plan: 'plan-4', yearlyThresholdPence: 3_274_500, rateBp: 900 }
	},
	'2026 to 2027': {
		'Plan 1': { plan: 'plan-1', yearlyThresholdPence: 2_690_000, rateBp: 900 },
		'Plan 2': { plan: 'plan-2', yearlyThresholdPence: 2_938_500, rateBp: 900 },
		'Plan 4': { plan: 'plan-4', yearlyThresholdPence: 3_379_500, rateBp: 900 },
		'Plan 5': { plan: 'plan-5', yearlyThresholdPence: 2_500_000, rateBp: 900 }
	}
};

// The same in each year offered
const POSTGRADUATE_LOAN: StudentLoanFigures = { yearlyThresholdPence: 2_100_000, rateBp: 600 };

function plansIn(year: string): Pick<TaxYear, 'studentLoanPlans'> {
	return { studentLoanPlans: Object.values(LOANS[year]) };
}

function loanIn(year: string, loanName: string): StudentLoanFigures {
	return loanName === 'Postgraduate loan' ? POSTGRADUATE_LOAN : LOANS[year][loanName];
}

// Each row holds the payday's threshold, a penny past it, the last earnings that repay £0.00 and
// the first that repay £1.00. Weekly and monthly thresholds are HMRC's published figures (Rates and
// thresholds for employers and the SL3 tables for each year, read 4 December 2026), so these rows
// also check that the yearly threshold ÷ 52 or ÷ 12, rounded down to the penny, gives each of them;
// two-weekly and four-weekly ones are worked by the same rule. £11.11 above at 9% is £0.9999 and
// £11.12 is £1.0008; £16.66 above at 6% is £0.9996 and £16.67 is £1.0002. Rounding to the penny
// first would make each last £0.00 repay £1.00, as it would for Plan 2 monthly in 2026 to 2027
const EDGES: readonly {
	year: string;
	payFrequency: PayFrequency;
	loanName: string;
	thresholdPence: number;
	pastThresholdPence: number;
	lastZeroPence: number;
	firstPoundPence: number;
}[] = [
	{
		year: '2024 to 2025',
		payFrequency: 'weekly',
		loanName: 'Plan 1',
		thresholdPence: 48_057,
		pastThresholdPence: 48_058,
		lastZeroPence: 49_168,
		firstPoundPence: 49_169
	},
	{
		year: '2024 to 2025',
		payFrequency: 'weekly',
		loanName: 'Plan 2',
		thresholdPence: 52_490,
		pastThresholdPence: 52_491,
		lastZeroPence: 53_601,
		firstPoundPence: 53_602
	},
	{
		year: '2024 to 2025',
		payFrequency: 'weekly',
		loanName: 'Plan 4',
		thresholdPence: 60_375,
		pastThresholdPence: 60_376,
		lastZeroPence: 61_486,
		firstPoundPence: 61_487
	},
	{
		year: '2024 to 2025',
		payFrequency: 'weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 40_384,
		pastThresholdPence: 40_385,
		lastZeroPence: 42_050,
		firstPoundPence: 42_051
	},
	{
		year: '2024 to 2025',
		payFrequency: 'two-weekly',
		loanName: 'Plan 1',
		thresholdPence: 96_115,
		pastThresholdPence: 96_116,
		lastZeroPence: 97_226,
		firstPoundPence: 97_227
	},
	{
		year: '2024 to 2025',
		payFrequency: 'two-weekly',
		loanName: 'Plan 2',
		thresholdPence: 104_980,
		pastThresholdPence: 104_981,
		lastZeroPence: 106_091,
		firstPoundPence: 106_092
	},
	{
		year: '2024 to 2025',
		payFrequency: 'two-weekly',
		loanName: 'Plan 4',
		thresholdPence: 120_750,
		pastThresholdPence: 120_751,
		lastZeroPence: 121_861,
		firstPoundPence: 121_862
	},
	{
		year: '2024 to 2025',
		payFrequency: 'two-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 80_769,
		pastThresholdPence: 80_770,
		lastZeroPence: 82_435,
		firstPoundPence: 82_436
	},
	{
		year: '2024 to 2025',
		payFrequency: 'four-weekly',
		loanName: 'Plan 1',
		thresholdPence: 192_230,
		pastThresholdPence: 192_231,
		lastZeroPence: 193_341,
		firstPoundPence: 193_342
	},
	{
		year: '2024 to 2025',
		payFrequency: 'four-weekly',
		loanName: 'Plan 2',
		thresholdPence: 209_961,
		pastThresholdPence: 209_962,
		lastZeroPence: 211_072,
		firstPoundPence: 211_073
	},
	{
		year: '2024 to 2025',
		payFrequency: 'four-weekly',
		loanName: 'Plan 4',
		thresholdPence: 241_500,
		pastThresholdPence: 241_501,
		lastZeroPence: 242_611,
		firstPoundPence: 242_612
	},
	{
		year: '2024 to 2025',
		payFrequency: 'four-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 161_538,
		pastThresholdPence: 161_539,
		lastZeroPence: 163_204,
		firstPoundPence: 163_205
	},
	{
		year: '2024 to 2025',
		payFrequency: 'monthly',
		loanName: 'Plan 1',
		thresholdPence: 208_250,
		pastThresholdPence: 208_251,
		lastZeroPence: 209_361,
		firstPoundPence: 209_362
	},
	{
		year: '2024 to 2025',
		payFrequency: 'monthly',
		loanName: 'Plan 2',
		thresholdPence: 227_458,
		pastThresholdPence: 227_459,
		lastZeroPence: 228_569,
		firstPoundPence: 228_570
	},
	{
		year: '2024 to 2025',
		payFrequency: 'monthly',
		loanName: 'Plan 4',
		thresholdPence: 261_625,
		pastThresholdPence: 261_626,
		lastZeroPence: 262_736,
		firstPoundPence: 262_737
	},
	{
		year: '2024 to 2025',
		payFrequency: 'monthly',
		loanName: 'Postgraduate loan',
		thresholdPence: 175_000,
		pastThresholdPence: 175_001,
		lastZeroPence: 176_666,
		firstPoundPence: 176_667
	},
	{
		year: '2025 to 2026',
		payFrequency: 'weekly',
		loanName: 'Plan 1',
		thresholdPence: 50_125,
		pastThresholdPence: 50_126,
		lastZeroPence: 51_236,
		firstPoundPence: 51_237
	},
	{
		year: '2025 to 2026',
		payFrequency: 'weekly',
		loanName: 'Plan 2',
		thresholdPence: 54_750,
		pastThresholdPence: 54_751,
		lastZeroPence: 55_861,
		firstPoundPence: 55_862
	},
	{
		year: '2025 to 2026',
		payFrequency: 'weekly',
		loanName: 'Plan 4',
		thresholdPence: 62_971,
		pastThresholdPence: 62_972,
		lastZeroPence: 64_082,
		firstPoundPence: 64_083
	},
	{
		year: '2025 to 2026',
		payFrequency: 'weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 40_384,
		pastThresholdPence: 40_385,
		lastZeroPence: 42_050,
		firstPoundPence: 42_051
	},
	{
		year: '2025 to 2026',
		payFrequency: 'two-weekly',
		loanName: 'Plan 1',
		thresholdPence: 100_250,
		pastThresholdPence: 100_251,
		lastZeroPence: 101_361,
		firstPoundPence: 101_362
	},
	{
		year: '2025 to 2026',
		payFrequency: 'two-weekly',
		loanName: 'Plan 2',
		thresholdPence: 109_500,
		pastThresholdPence: 109_501,
		lastZeroPence: 110_611,
		firstPoundPence: 110_612
	},
	{
		year: '2025 to 2026',
		payFrequency: 'two-weekly',
		loanName: 'Plan 4',
		thresholdPence: 125_942,
		pastThresholdPence: 125_943,
		lastZeroPence: 127_053,
		firstPoundPence: 127_054
	},
	{
		year: '2025 to 2026',
		payFrequency: 'two-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 80_769,
		pastThresholdPence: 80_770,
		lastZeroPence: 82_435,
		firstPoundPence: 82_436
	},
	{
		year: '2025 to 2026',
		payFrequency: 'four-weekly',
		loanName: 'Plan 1',
		thresholdPence: 200_500,
		pastThresholdPence: 200_501,
		lastZeroPence: 201_611,
		firstPoundPence: 201_612
	},
	{
		year: '2025 to 2026',
		payFrequency: 'four-weekly',
		loanName: 'Plan 2',
		thresholdPence: 219_000,
		pastThresholdPence: 219_001,
		lastZeroPence: 220_111,
		firstPoundPence: 220_112
	},
	{
		year: '2025 to 2026',
		payFrequency: 'four-weekly',
		loanName: 'Plan 4',
		thresholdPence: 251_884,
		pastThresholdPence: 251_885,
		lastZeroPence: 252_995,
		firstPoundPence: 252_996
	},
	{
		year: '2025 to 2026',
		payFrequency: 'four-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 161_538,
		pastThresholdPence: 161_539,
		lastZeroPence: 163_204,
		firstPoundPence: 163_205
	},
	{
		year: '2025 to 2026',
		payFrequency: 'monthly',
		loanName: 'Plan 1',
		thresholdPence: 217_208,
		pastThresholdPence: 217_209,
		lastZeroPence: 218_319,
		firstPoundPence: 218_320
	},
	{
		year: '2025 to 2026',
		payFrequency: 'monthly',
		loanName: 'Plan 2',
		thresholdPence: 237_250,
		pastThresholdPence: 237_251,
		lastZeroPence: 238_361,
		firstPoundPence: 238_362
	},
	{
		year: '2025 to 2026',
		payFrequency: 'monthly',
		loanName: 'Plan 4',
		thresholdPence: 272_875,
		pastThresholdPence: 272_876,
		lastZeroPence: 273_986,
		firstPoundPence: 273_987
	},
	{
		year: '2025 to 2026',
		payFrequency: 'monthly',
		loanName: 'Postgraduate loan',
		thresholdPence: 175_000,
		pastThresholdPence: 175_001,
		lastZeroPence: 176_666,
		firstPoundPence: 176_667
	},
	{
		year: '2026 to 2027',
		payFrequency: 'weekly',
		loanName: 'Plan 1',
		thresholdPence: 51_730,
		pastThresholdPence: 51_731,
		lastZeroPence: 52_841,
		firstPoundPence: 52_842
	},
	{
		year: '2026 to 2027',
		payFrequency: 'weekly',
		loanName: 'Plan 2',
		thresholdPence: 56_509,
		pastThresholdPence: 56_510,
		lastZeroPence: 57_620,
		firstPoundPence: 57_621
	},
	{
		year: '2026 to 2027',
		payFrequency: 'weekly',
		loanName: 'Plan 4',
		thresholdPence: 64_990,
		pastThresholdPence: 64_991,
		lastZeroPence: 66_101,
		firstPoundPence: 66_102
	},
	{
		year: '2026 to 2027',
		payFrequency: 'weekly',
		loanName: 'Plan 5',
		thresholdPence: 48_076,
		pastThresholdPence: 48_077,
		lastZeroPence: 49_187,
		firstPoundPence: 49_188
	},
	{
		year: '2026 to 2027',
		payFrequency: 'weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 40_384,
		pastThresholdPence: 40_385,
		lastZeroPence: 42_050,
		firstPoundPence: 42_051
	},
	{
		year: '2026 to 2027',
		payFrequency: 'two-weekly',
		loanName: 'Plan 1',
		thresholdPence: 103_461,
		pastThresholdPence: 103_462,
		lastZeroPence: 104_572,
		firstPoundPence: 104_573
	},
	{
		year: '2026 to 2027',
		payFrequency: 'two-weekly',
		loanName: 'Plan 2',
		thresholdPence: 113_019,
		pastThresholdPence: 113_020,
		lastZeroPence: 114_130,
		firstPoundPence: 114_131
	},
	{
		year: '2026 to 2027',
		payFrequency: 'two-weekly',
		loanName: 'Plan 4',
		thresholdPence: 129_980,
		pastThresholdPence: 129_981,
		lastZeroPence: 131_091,
		firstPoundPence: 131_092
	},
	{
		year: '2026 to 2027',
		payFrequency: 'two-weekly',
		loanName: 'Plan 5',
		thresholdPence: 96_153,
		pastThresholdPence: 96_154,
		lastZeroPence: 97_264,
		firstPoundPence: 97_265
	},
	{
		year: '2026 to 2027',
		payFrequency: 'two-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 80_769,
		pastThresholdPence: 80_770,
		lastZeroPence: 82_435,
		firstPoundPence: 82_436
	},
	{
		year: '2026 to 2027',
		payFrequency: 'four-weekly',
		loanName: 'Plan 1',
		thresholdPence: 206_923,
		pastThresholdPence: 206_924,
		lastZeroPence: 208_034,
		firstPoundPence: 208_035
	},
	{
		year: '2026 to 2027',
		payFrequency: 'four-weekly',
		loanName: 'Plan 2',
		thresholdPence: 226_038,
		pastThresholdPence: 226_039,
		lastZeroPence: 227_149,
		firstPoundPence: 227_150
	},
	{
		year: '2026 to 2027',
		payFrequency: 'four-weekly',
		loanName: 'Plan 4',
		thresholdPence: 259_961,
		pastThresholdPence: 259_962,
		lastZeroPence: 261_072,
		firstPoundPence: 261_073
	},
	{
		year: '2026 to 2027',
		payFrequency: 'four-weekly',
		loanName: 'Plan 5',
		thresholdPence: 192_307,
		pastThresholdPence: 192_308,
		lastZeroPence: 193_418,
		firstPoundPence: 193_419
	},
	{
		year: '2026 to 2027',
		payFrequency: 'four-weekly',
		loanName: 'Postgraduate loan',
		thresholdPence: 161_538,
		pastThresholdPence: 161_539,
		lastZeroPence: 163_204,
		firstPoundPence: 163_205
	},
	{
		year: '2026 to 2027',
		payFrequency: 'monthly',
		loanName: 'Plan 1',
		thresholdPence: 224_166,
		pastThresholdPence: 224_167,
		lastZeroPence: 225_277,
		firstPoundPence: 225_278
	},
	{
		year: '2026 to 2027',
		payFrequency: 'monthly',
		loanName: 'Plan 2',
		thresholdPence: 244_875,
		pastThresholdPence: 244_876,
		lastZeroPence: 245_986,
		firstPoundPence: 245_987
	},
	{
		year: '2026 to 2027',
		payFrequency: 'monthly',
		loanName: 'Plan 4',
		thresholdPence: 281_625,
		pastThresholdPence: 281_626,
		lastZeroPence: 282_736,
		firstPoundPence: 282_737
	},
	{
		year: '2026 to 2027',
		payFrequency: 'monthly',
		loanName: 'Plan 5',
		thresholdPence: 208_333,
		pastThresholdPence: 208_334,
		lastZeroPence: 209_444,
		firstPoundPence: 209_445
	},
	{
		year: '2026 to 2027',
		payFrequency: 'monthly',
		loanName: 'Postgraduate loan',
		thresholdPence: 175_000,
		pastThresholdPence: 175_001,
		lastZeroPence: 176_666,
		firstPoundPence: 176_667
	}
];

describe('loanDeductionPence', () => {
	it.for(
		EDGES.flatMap(
			({ thresholdPence, pastThresholdPence, lastZeroPence, firstPoundPence, ...row }) => [
				{ ...row, point: 'the threshold', earningsPence: thresholdPence, expectedPence: 0 },
				{ ...row, point: 'a penny past', earningsPence: pastThresholdPence, expectedPence: 0 },
				{ ...row, point: 'the last £0.00', earningsPence: lastZeroPence, expectedPence: 0 },
				{ ...row, point: 'the first £1.00', earningsPence: firstPoundPence, expectedPence: 100 }
			]
		)
	)(
		'should repay $expectedPence pence at $point, $year $payFrequency $loanName',
		({ year, payFrequency, loanName, earningsPence, expectedPence }) => {
			expect(loanDeductionPence(earningsPence, loanIn(year, loanName), payFrequency)).toBe(
				expectedPence
			);
		}
	);

	// Worked by hand. HMRC's own examples in the SL3 tables for each year print £4.29, £4.38 and
	// £4.44 and round them down to £4.00. The postgraduate loan example in the 2024 to 2025 and
	// 2025 to 2026 tables has the 2026 to 2027 example's figures, as that loan's figures are the
	// same in each year, so it needs no row of its own. The change of pay interval rows are two
	// single paydays from that example in HMRC's "Student loan and postgraduate loan repayment
	// guidance for employers". GOV.UK's "Repaying your student loan: how much you repay" examples
	// are worked with HMRC's payday thresholds. Two-weekly and four-weekly thresholds come from the
	// specification's formula, where the SL3 tables' average week gives £1.00, £2.00 and £4.00
	// less. The last two rows are a penny that adds £1.00
	it.for<{
		row: string;
		year: string;
		payFrequency: PayFrequency;
		loanName: string;
		earningsPence: number;
		expectedPence: number;
	}>([
		{
			row: "HMRC's 2026 to 2027 Plan 1 example",
			year: '2026 to 2027',
			payFrequency: 'weekly',
			loanName: 'Plan 1',
			earningsPence: 56_500,
			expectedPence: 400
		},
		{
			row: "HMRC's 2026 to 2027 postgraduate loan example",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Postgraduate loan',
			earningsPence: 208_300,
			expectedPence: 1900
		},
		{
			row: "HMRC's 2025 to 2026 Plan 1 example",
			year: '2025 to 2026',
			payFrequency: 'weekly',
			loanName: 'Plan 1',
			earningsPence: 55_000,
			expectedPence: 400
		},
		{
			row: "HMRC's 2024 to 2025 Plan 1 example",
			year: '2024 to 2025',
			payFrequency: 'weekly',
			loanName: 'Plan 1',
			earningsPence: 53_000,
			expectedPence: 400
		},
		{
			row: "HMRC's change of pay interval example, a week",
			year: '2026 to 2027',
			payFrequency: 'weekly',
			loanName: 'Plan 1',
			earningsPence: 70_000,
			expectedPence: 1600
		},
		{
			row: "HMRC's change of pay interval example, a month",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 1',
			earningsPence: 280_000,
			expectedPence: 5000
		},
		{
			row: "GOV.UK's Plan 1 example",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 1',
			earningsPence: 275_000,
			expectedPence: 4500
		},
		{
			row: "GOV.UK's Plan 4 example",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 4',
			earningsPence: 300_000,
			expectedPence: 1600
		},
		{
			row: "GOV.UK's Plan 2 example",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 2',
			earningsPence: 250_000,
			expectedPence: 400
		},
		{
			row: "GOV.UK's postgraduate loan example",
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Postgraduate loan',
			earningsPence: 250_000,
			expectedPence: 4500
		},
		{
			row: 'two-weekly by the formula',
			year: '2026 to 2027',
			payFrequency: 'two-weekly',
			loanName: 'Plan 2',
			earningsPence: 115_000,
			expectedPence: 100
		},
		{
			row: 'two-weekly by the formula',
			year: '2026 to 2027',
			payFrequency: 'two-weekly',
			loanName: 'Plan 2',
			earningsPence: 115_242,
			expectedPence: 200
		},
		{
			row: 'four-weekly by the formula',
			year: '2026 to 2027',
			payFrequency: 'four-weekly',
			loanName: 'Plan 2',
			earningsPence: 230_483,
			expectedPence: 400
		},
		{
			row: 'a penny below a new pound',
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 2',
			earningsPence: 291_541,
			expectedPence: 4100
		},
		{
			row: 'a penny that adds £1.00',
			year: '2026 to 2027',
			payFrequency: 'monthly',
			loanName: 'Plan 2',
			earningsPence: 291_542,
			expectedPence: 4200
		}
	])(
		'should repay $expectedPence pence on $earningsPence pence, $row',
		({ year, payFrequency, loanName, earningsPence, expectedPence }) => {
			expect(loanDeductionPence(earningsPence, loanIn(year, loanName), payFrequency)).toBe(
				expectedPence
			);
		}
	);

	it('should repay nothing on no pay', () => {
		expect(loanDeductionPence(0, loanIn('2026 to 2027', 'Plan 5'), 'weekly')).toBe(0);
	});
});

describe('studentLoanFigures', () => {
	// The ticked plan with the lowest threshold that the year has. Plan 5 is the lowest in 2026 to
	// 2027 and has no figures before it, where Plan 1 is the lowest. Plan 5 comes last in the
	// year's table, so taking the first ticked plan in the table's order would pick Plan 2 for
	// Plans 2 and 5 and Plan 1 for all four plans in 2026 to 2027, and taking the first in the
	// order ticked would pick Plan 4 for all four
	it.for<{
		row: string;
		year: string;
		plans: StudentLoans['plans'];
		expected?: TaxYear['studentLoanPlans'][number];
	}>([
		{
			row: 'Plans 1 and 2',
			year: '2026 to 2027',
			plans: ['plan-1', 'plan-2'],
			expected: LOANS['2026 to 2027']['Plan 1']
		},
		{
			row: 'Plans 2 and 5',
			year: '2026 to 2027',
			plans: ['plan-2', 'plan-5'],
			expected: LOANS['2026 to 2027']['Plan 5']
		},
		{
			row: 'Plans 2 and 5',
			year: '2025 to 2026',
			plans: ['plan-2', 'plan-5'],
			expected: LOANS['2025 to 2026']['Plan 2']
		},
		{ row: 'Plan 5 alone', year: '2024 to 2025', plans: ['plan-5'] },
		{
			row: 'all four plans',
			year: '2026 to 2027',
			plans: ['plan-4', 'plan-2', 'plan-1', 'plan-5'],
			expected: LOANS['2026 to 2027']['Plan 5']
		},
		{
			row: 'all four plans',
			year: '2024 to 2025',
			plans: ['plan-4', 'plan-2', 'plan-1', 'plan-5'],
			expected: LOANS['2024 to 2025']['Plan 1']
		},
		{ row: 'only the postgraduate loan', year: '2026 to 2027', plans: [] }
	])('should pick the figures for $row in $year', ({ year, plans, expected }) => {
		expect(studentLoanFigures(plans, plansIn(year))).toEqual(expected);
	});
});

describe('isLoanRefundPossible', () => {
	// Worked by hand in 2026 to 2027: a refund can be asked for when payslips took a loan and the
	// year's earnings for NI are below its yearly threshold. With Plans 1 and 2 ticked the loan is
	// Plan 1, the lower, whose £26,900 the year's £27,000 is not below
	it.for<{
		row: string;
		yearEarningsPence: number;
		yearDeductionPence: number;
		loanName: string;
		isPossible: boolean;
	}>([
		{
			row: '£27,000 on Plan 1',
			yearEarningsPence: 2_700_000,
			yearDeductionPence: 24_800,
			loanName: 'Plan 1',
			isPossible: false
		},
		{
			row: 'Plan 2 at the threshold',
			yearEarningsPence: 2_938_500,
			yearDeductionPence: 44_400,
			loanName: 'Plan 2',
			isPossible: false
		},
		{
			row: 'Plan 2 a penny below',
			yearEarningsPence: 2_938_499,
			yearDeductionPence: 44_400,
			loanName: 'Plan 2',
			isPossible: true
		},
		{
			row: 'the postgraduate loan with nothing taken',
			yearEarningsPence: 1_516_666,
			yearDeductionPence: 0,
			loanName: 'Postgraduate loan',
			isPossible: false
		},
		{
			row: 'the postgraduate loan with £1.00 taken',
			yearEarningsPence: 1_516_667,
			yearDeductionPence: 100,
			loanName: 'Postgraduate loan',
			isPossible: true
		}
	])(
		'should give $isPossible for $row',
		({ yearEarningsPence, yearDeductionPence, loanName, isPossible }) => {
			expect(
				isLoanRefundPossible({
					yearEarningsPence,
					yearDeductionPence,
					loan: loanIn('2026 to 2027', loanName)
				})
			).toBe(isPossible);
		}
	);

	it('should give false when the loan does not run', () => {
		expect(isLoanRefundPossible({ yearEarningsPence: 0, yearDeductionPence: 0 })).toBe(false);
	});
});

describe('isPlan5BeforeRepayments', () => {
	// Plan 5 ticked in a year before 2026 to 2027 takes nothing and shows the note, whatever else
	// is ticked
	it.for<{ ticked: string; year: string; loans?: StudentLoans; isBefore: boolean }>([
		{
			ticked: 'Plans 2 and 5',
			year: '2025 to 2026',
			loans: { plans: ['plan-2', 'plan-5'], hasPostgraduateLoan: false },
			isBefore: true
		},
		{
			ticked: 'Plans 2 and 5',
			year: '2026 to 2027',
			loans: { plans: ['plan-2', 'plan-5'], hasPostgraduateLoan: false },
			isBefore: false
		},
		{
			ticked: 'Plan 2 alone',
			year: '2025 to 2026',
			loans: { plans: ['plan-2'], hasPostgraduateLoan: true },
			isBefore: false
		},
		{ ticked: 'no loan', year: '2024 to 2025', isBefore: false }
	])('should give $isBefore for $ticked in $year', ({ year, loans, isBefore }) => {
		expect(isPlan5BeforeRepayments(loans, plansIn(year))).toBe(isBefore);
	});
});
