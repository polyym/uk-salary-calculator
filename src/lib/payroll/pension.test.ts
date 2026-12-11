import type { PayFrequency, PensionThresholds, TaxBand } from '#lib/tax-years.ts';
import type { Pension, PensionBase, PensionEntries } from './pension.ts';
import { describe, expect, it } from 'vitest';
import {
	AMOUNT_FORMAT_MESSAGE,
	AMOUNT_MISSING_MESSAGE,
	AMOUNT_ZERO_MESSAGE,
	PENSION_RATE_MESSAGE
} from '#lib/errors.ts';
import { LONG_DIGITS_TEXT, LONG_INPUT_TIMEOUT_MS, LONG_LETTERS_TEXT } from '#lib/testing.ts';
import {
	automaticEnrolmentNote,
	isPercentageOfGrossPay,
	pensionContributionPence,
	readPension,
	readPensionRate,
	reliefAtSourceSharesBp,
	reliefToClaimPence,
	taxReliefAddedPence
} from './pension.ts';

// The Pensions Regulator's "Automatic enrolment earnings thresholds" and article 3 of SI
// 2021/314, read 4 December 2026, the same in each year offered: the rounded figures for
// each pay period. Written out so that these tests do not change when the year's data does
const THRESHOLDS: Readonly<Record<PayFrequency, PensionThresholds>> = {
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
};

// The bands outside Scotland in each year offered, written out as above
const BANDS: readonly TaxBand[] = [
	{ upToPence: 3_770_000, rateBp: 2000 },
	{ upToPence: 12_514_000, rateBp: 4000 },
	{ rateBp: 4500 }
];

// The Scottish bands in 2026 to 2027, written out as above
const SCOTTISH_BANDS: readonly TaxBand[] = [
	{ upToPence: 396_700, rateBp: 1900 },
	{ upToPence: 1_695_600, rateBp: 2000 },
	{ upToPence: 3_109_200, rateBp: 2100 },
	{ upToPence: 6_243_000, rateBp: 4200 },
	{ upToPence: 12_514_000, rateBp: 4500 },
	{ rateBp: 4800 }
];

function percentage(rateBp: number, base: PensionBase): Pick<Pension, 'contribution'> {
	return { contribution: { kind: 'percentage', rateBp, base } };
}

describe('readPensionRate', () => {
	it.for([
		{ text: '5', rateBp: 500 },
		{ text: '5.25', rateBp: 525 },
		{ text: '0.01', rateBp: 1 },
		{ text: '100', rateBp: 10_000 },
		{ text: ' 8 ', rateBp: 800 },
		{ text: '5%', rateBp: 500 },
		{ text: '5.25 %', rateBp: 525 },
		{ text: '5% ', rateBp: 500 }
	])('should read "$text" as $rateBp basis points', ({ text, rateBp }) => {
		expect(readPensionRate(text)).toEqual({ success: true, data: rateBp });
	});

	// More than 0 and at most 100, with at most two decimal places, and a blank field gets the
	// message too. A % sign is dropped once, after the number
	it.for([
		{ text: '' },
		{ text: '0' },
		{ text: '100.01' },
		{ text: '5.255' },
		{ text: '5%%' },
		{ text: '%5' }
	])('should refuse "$text"', ({ text }) => {
		expect(readPensionRate(text)).toEqual({ success: false, error: PENSION_RATE_MESSAGE });
	});

	// The digits pass the pattern and read as Infinity, which the upper limit turns away
	it.for([
		{ label: 'a run of 100,000 digits', text: LONG_DIGITS_TEXT },
		{ label: 'a run of 100,000 letters', text: LONG_LETTERS_TEXT }
	])('should refuse $label quickly', { timeout: LONG_INPUT_TIMEOUT_MS }, ({ text }) => {
		expect(readPensionRate(text)).toEqual({ success: false, error: PENSION_RATE_MESSAGE });
	});
});

describe('readPension', () => {
	// An employer scheme paying 5% of gross pay under net pay, with an amount of £100 a month
	// typed and hidden. Each row changes what it tests
	const ENTRIES: PensionEntries = {
		type: 'employer-scheme',
		pickedRelief: 'net-pay',
		contributionKind: 'percentage',
		rateText: '5',
		pickedBase: 'gross-pay',
		amountText: '100',
		amountPeriod: 'monthly'
	};

	// Salary sacrifice has no relief method and a personal pension always uses relief at
	// source, whatever method was picked last; the other two types use the one picked.
	// Automatic enrolment always works on qualifying earnings, whatever base was picked last,
	// and the other types keep the base picked
	it.for<{
		type: Pension['type'];
		pickedRelief: 'net-pay' | 'relief-at-source';
		pickedBase: PensionBase;
		relief: Pension['relief'];
		base: PensionBase;
	}>([
		{
			type: 'automatic-enrolment',
			pickedRelief: 'relief-at-source',
			pickedBase: 'gross-pay',
			relief: 'relief-at-source',
			base: 'qualifying-earnings'
		},
		{
			type: 'employer-scheme',
			pickedRelief: 'relief-at-source',
			pickedBase: 'gross-pay',
			relief: 'relief-at-source',
			base: 'gross-pay'
		},
		{
			type: 'employer-scheme',
			pickedRelief: 'net-pay',
			pickedBase: 'qualifying-earnings',
			relief: 'net-pay',
			base: 'qualifying-earnings'
		},
		{
			type: 'salary-sacrifice',
			pickedRelief: 'relief-at-source',
			pickedBase: 'gross-pay',
			relief: 'salary-sacrifice',
			base: 'gross-pay'
		},
		{
			type: 'salary-sacrifice',
			pickedRelief: 'net-pay',
			pickedBase: 'qualifying-earnings',
			relief: 'salary-sacrifice',
			base: 'qualifying-earnings'
		},
		{
			type: 'personal-pension',
			pickedRelief: 'net-pay',
			pickedBase: 'qualifying-earnings',
			relief: 'relief-at-source',
			base: 'qualifying-earnings'
		},
		{
			type: 'personal-pension',
			pickedRelief: 'relief-at-source',
			pickedBase: 'gross-pay',
			relief: 'relief-at-source',
			base: 'gross-pay'
		}
	])(
		'should give $type with $pickedRelief and $pickedBase picked $relief on $base',
		({ type, pickedRelief, pickedBase, relief, base }) => {
			expect(readPension({ ...ENTRIES, type, pickedRelief, pickedBase })).toEqual({
				success: true,
				data: { type, relief, contribution: { kind: 'percentage', rateBp: 500, base } }
			});
		}
	);

	// A fixed amount has no base, so automatic enrolment keeps it as given
	it('should keep a fixed amount as given on automatic enrolment', () => {
		expect(
			readPension({
				...ENTRIES,
				type: 'automatic-enrolment',
				contributionKind: 'fixed',
				amountPeriod: 'weekly'
			})
		).toEqual({
			success: true,
			data: {
				type: 'automatic-enrolment',
				relief: 'net-pay',
				contribution: { kind: 'fixed', amountPence: 10_000, amountPeriod: 'weekly' }
			}
		});
	});

	it('should give no pension for none, whatever is typed', () => {
		expect(readPension({ ...ENTRIES, type: 'none', rateText: '', amountText: 'ten' })).toEqual({
			success: true,
			data: undefined
		});
	});

	// Only the field the contribution shows is read, and a blank one is wrong once a type is
	// picked
	it.for<{
		label: string;
		contributionKind: Pension['contribution']['kind'];
		rateText: string;
		amountText: string;
		error: string;
	}>([
		{
			label: 'a blank percentage',
			contributionKind: 'percentage',
			rateText: '',
			amountText: '100',
			error: PENSION_RATE_MESSAGE
		},
		{
			label: 'a percentage of 0',
			contributionKind: 'percentage',
			rateText: '0',
			amountText: '100',
			error: PENSION_RATE_MESSAGE
		},
		{
			label: 'a blank amount',
			contributionKind: 'fixed',
			rateText: '5',
			amountText: '',
			error: AMOUNT_MISSING_MESSAGE
		},
		{
			label: 'an amount of £0',
			contributionKind: 'fixed',
			rateText: '5',
			amountText: '0',
			error: AMOUNT_ZERO_MESSAGE
		},
		{
			label: 'an amount that cannot be read',
			contributionKind: 'fixed',
			rateText: '5',
			amountText: 'ten',
			error: AMOUNT_FORMAT_MESSAGE
		}
	])('should refuse $label', ({ contributionKind, rateText, amountText, error }) => {
		expect(readPension({ ...ENTRIES, contributionKind, rateText, amountText })).toEqual({
			success: false,
			error
		});
	});

	it('should read a percentage whatever the hidden amount holds', () => {
		expect(readPension({ ...ENTRIES, rateText: '5.25%', amountText: 'ten' })).toEqual({
			success: true,
			data: {
				type: 'employer-scheme',
				relief: 'net-pay',
				contribution: { kind: 'percentage', rateBp: 525, base: 'gross-pay' }
			}
		});
	});

	it('should read an amount whatever the hidden percentage holds', () => {
		expect(
			readPension({ ...ENTRIES, contributionKind: 'fixed', rateText: '', amountText: '£1,250.50' })
		).toEqual({
			success: true,
			data: {
				type: 'employer-scheme',
				relief: 'net-pay',
				contribution: { kind: 'fixed', amountPence: 125_050, amountPeriod: 'monthly' }
			}
		});
	});
});

describe('isPercentageOfGrossPay', () => {
	// Only a percentage of gross pay lets the scheme leave a bonus or overtime out, and automatic
	// enrolment works on qualifying earnings whatever base was picked last. The page starts on no
	// pension with gross pay picked
	it.for<{
		label: string;
		type: Pension['type'] | 'none';
		contributionKind: Pension['contribution']['kind'];
		pickedBase: PensionBase;
		expected: boolean;
	}>([
		{
			label: 'a percentage of gross pay',
			type: 'employer-scheme',
			contributionKind: 'percentage',
			pickedBase: 'gross-pay',
			expected: true
		},
		{
			label: 'no pension',
			type: 'none',
			contributionKind: 'percentage',
			pickedBase: 'gross-pay',
			expected: false
		},
		{
			label: 'a fixed amount',
			type: 'employer-scheme',
			contributionKind: 'fixed',
			pickedBase: 'gross-pay',
			expected: false
		},
		{
			label: 'a percentage of qualifying earnings',
			type: 'employer-scheme',
			contributionKind: 'percentage',
			pickedBase: 'qualifying-earnings',
			expected: false
		},
		{
			label: 'automatic enrolment with gross pay picked',
			type: 'automatic-enrolment',
			contributionKind: 'percentage',
			pickedBase: 'gross-pay',
			expected: false
		}
	])('should give $expected for $label', ({ type, contributionKind, pickedBase, expected }) => {
		expect(isPercentageOfGrossPay(type, contributionKind, pickedBase)).toBe(expected);
	});
});

describe('pensionContributionPence', () => {
	// Worked by hand: qualifying earnings are the smaller of the payday's pay and the upper
	// limit, less the lower limit, never below £0, and 5% of them to the nearest penny. A penny
	// over the lower limit gives 0.05p, so £0.00
	it.for<{ payFrequency: PayFrequency; payPence: number; contributionPence: number }>([
		{ payFrequency: 'weekly', payPence: 12_000, contributionPence: 0 },
		{ payFrequency: 'weekly', payPence: 12_001, contributionPence: 0 },
		{ payFrequency: 'weekly', payPence: 96_700, contributionPence: 4235 },
		{ payFrequency: 'weekly', payPence: 96_701, contributionPence: 4235 },
		{ payFrequency: 'two-weekly', payPence: 24_000, contributionPence: 0 },
		{ payFrequency: 'two-weekly', payPence: 24_001, contributionPence: 0 },
		{ payFrequency: 'two-weekly', payPence: 193_400, contributionPence: 8470 },
		{ payFrequency: 'two-weekly', payPence: 193_401, contributionPence: 8470 },
		{ payFrequency: 'four-weekly', payPence: 48_000, contributionPence: 0 },
		{ payFrequency: 'four-weekly', payPence: 48_001, contributionPence: 0 },
		{ payFrequency: 'four-weekly', payPence: 386_700, contributionPence: 16_935 },
		{ payFrequency: 'four-weekly', payPence: 386_701, contributionPence: 16_935 },
		{ payFrequency: 'monthly', payPence: 52_000, contributionPence: 0 },
		{ payFrequency: 'monthly', payPence: 52_001, contributionPence: 0 },
		{ payFrequency: 'monthly', payPence: 418_900, contributionPence: 18_345 },
		{ payFrequency: 'monthly', payPence: 418_901, contributionPence: 18_345 },
		{ payFrequency: 'weekly', payPence: 120_000, contributionPence: 4235 },
		{ payFrequency: 'monthly', payPence: 0, contributionPence: 0 }
	])(
		'should take $contributionPence pence of 5% of qualifying earnings on $payPence pence of $payFrequency pay',
		({ payFrequency, payPence, contributionPence }) => {
			expect(
				pensionContributionPence(
					percentage(500, 'qualifying-earnings'),
					{ grossPayPence: payPence, pensionablePayPence: payPence },
					payFrequency,
					THRESHOLDS[payFrequency]
				)
			).toBe(contributionPence);
		}
	);

	// Worked by hand, all paid monthly. (£2,916.70 − £520) × 5% = £119.835, an exact half penny,
	// so up to £119.84. (£2,916.67 − £520) × 5.25% = £125.8252, so £125.83. £3,000.00 of salary
	// and a £5,000.00 bonus: £8,000.00 is over £4,189, so qualifying earnings give £3,669.00 ×
	// 5% = £183.45; 5% of the £3,000.00 pensionable is £150.00; with the bonus pensionable, 5% of
	// £8,000.00 is £400.00. A bonus payday of £4,190.00 gives the whole band, £183.45, as
	// £4,189.00 does above. £520.10 gives 0.5p, an exact half penny, so £0.01, while £520.00 and
	// £520.01 give £0.00 above
	it.for<{
		row: string;
		contribution: Pick<Pension, 'contribution'>;
		grossPayPence: number;
		pensionablePayPence: number;
		contributionPence: number;
	}>([
		{
			row: '5% of qualifying earnings with an exact half penny',
			contribution: percentage(500, 'qualifying-earnings'),
			grossPayPence: 291_670,
			pensionablePayPence: 291_670,
			contributionPence: 11_984
		},
		{
			row: '5.25% of qualifying earnings',
			contribution: percentage(525, 'qualifying-earnings'),
			grossPayPence: 291_667,
			pensionablePayPence: 291_667,
			contributionPence: 12_583
		},
		{
			row: '5% of qualifying earnings on a salary and bonus over the upper limit',
			contribution: percentage(500, 'qualifying-earnings'),
			grossPayPence: 800_000,
			pensionablePayPence: 300_000,
			contributionPence: 18_345
		},
		{
			row: '5% of gross pay with the bonus not pensionable',
			contribution: percentage(500, 'gross-pay'),
			grossPayPence: 800_000,
			pensionablePayPence: 300_000,
			contributionPence: 15_000
		},
		{
			row: '5% of gross pay with the bonus pensionable',
			contribution: percentage(500, 'gross-pay'),
			grossPayPence: 800_000,
			pensionablePayPence: 800_000,
			contributionPence: 40_000
		},
		{
			row: '5% of qualifying earnings on a bonus payday £1 over the upper limit',
			contribution: percentage(500, 'qualifying-earnings'),
			grossPayPence: 419_000,
			pensionablePayPence: 300_000,
			contributionPence: 18_345
		},
		{
			row: '5% of qualifying earnings on a payday 10p over the lower limit',
			contribution: percentage(500, 'qualifying-earnings'),
			grossPayPence: 52_010,
			pensionablePayPence: 25_000,
			contributionPence: 1
		}
	])(
		'should take $contributionPence pence of $row',
		({ contribution, grossPayPence, pensionablePayPence, contributionPence }) => {
			expect(
				pensionContributionPence(
					contribution,
					{ grossPayPence, pensionablePayPence },
					'monthly',
					THRESHOLDS.monthly
				)
			).toBe(contributionPence);
		}
	);

	// A fixed amount takes no notice of the pay, so £100 a week is run on no pay, on pay at the
	// monthly lower limit and on £10,000.00. £100 a week on monthly pay is £100 × 52 ÷ 12 =
	// £433.333, so £433.33, and £250 a month on monthly pay is £250.00 as entered
	it.for([
		{
			amountPence: 10_000,
			amountPeriod: 'weekly',
			payPence: 0,
			contributionPence: 43_333
		},
		{
			amountPence: 10_000,
			amountPeriod: 'weekly',
			payPence: 52_000,
			contributionPence: 43_333
		},
		{
			amountPence: 10_000,
			amountPeriod: 'weekly',
			payPence: 1_000_000,
			contributionPence: 43_333
		},
		{
			amountPence: 25_000,
			amountPeriod: 'monthly',
			payPence: 0,
			contributionPence: 25_000
		}
	] as const)(
		'should take $contributionPence pence of a $amountPeriod fixed amount on $payPence pence of pay',
		({ amountPence, amountPeriod, payPence, contributionPence }) => {
			expect(
				pensionContributionPence(
					{ contribution: { kind: 'fixed', amountPence, amountPeriod } },
					{ grossPayPence: payPence, pensionablePayPence: payPence },
					'monthly',
					THRESHOLDS.monthly
				)
			).toBe(contributionPence);
		}
	);
});

describe('taxReliefAddedPence', () => {
	// £100 and £1,000 are HMRC's examples in PTM044220 under "Making a contribution" and "Total
	// contributions declaration", and £50 matches GOV.UK's £10 on a £50 gross. Worked by hand,
	// 20% of £119.83 is £23.966, so £23.97
	it.for([
		{ grossPence: 10_000, reliefPence: 2000 },
		{ grossPence: 100_000, reliefPence: 20_000 },
		{ grossPence: 11_983, reliefPence: 2397 },
		{ grossPence: 5000, reliefPence: 1000 },
		{ grossPence: 0, reliefPence: 0 }
	])('should add $reliefPence pence to $grossPence pence', ({ grossPence, reliefPence }) => {
		expect(taxReliefAddedPence(grossPence, 2000)).toBe(reliefPence);
	});
});

describe('reliefAtSourceSharesBp', () => {
	// At the basic rate of 20%, HMRC's £100 contribution in PTM044220 is £20 from HMRC and £80
	// from the worker. A made-up basic rate of 25% gives 25% and 75%. The second band's rate
	// differs from the first, so a split that read it fails
	it.for([
		{ basicRateBp: 2000, hmrcBp: 2000, workerBp: 8000 },
		{ basicRateBp: 2500, hmrcBp: 2500, workerBp: 7500 }
	])(
		'should give HMRC $hmrcBp and the worker $workerBp at a basic rate of $basicRateBp',
		({ basicRateBp, hmrcBp, workerBp }) => {
			const restOfUkBands: readonly TaxBand[] = [
				{ upToPence: 3_770_000, rateBp: basicRateBp },
				{ rateBp: 4000 }
			];
			expect(reliefAtSourceSharesBp({ restOfUkBands })).toEqual({ hmrcBp, workerBp });
		}
	);
});

describe('reliefToClaimPence', () => {
	// Worked by hand. Relief at source of 10% of gross pay on £110,000.04: tax on £97,430.04 is
	// £31,432.01, and with both limits raised by the £11,000.04 of contributions it is
	// £29,232.00, so £2,200.01 to claim. In 2024 to 2025, £12,000 on £47,700: £11,540.00 less
	// £9,540.00 with the limits raised, £2,000.00, as GOV.UK gives. 5% of qualifying earnings on
	// £35,000.04: £22,430.04 is all at 20%, so raising the limits changes nothing
	it.for([
		{
			row: '£11,000.04 on £97,430.04',
			taxableIncomePence: 9_743_004,
			reliefAtSourceContributionsPence: 1_100_004,
			reliefPence: 220_001
		},
		{
			row: '£12,000 on £47,700',
			taxableIncomePence: 4_770_000,
			reliefAtSourceContributionsPence: 1_200_000,
			reliefPence: 200_000
		},
		{
			row: '£1,437.96 on £22,430.04',
			taxableIncomePence: 2_243_004,
			reliefAtSourceContributionsPence: 143_796,
			reliefPence: 0
		},
		{
			row: '£0',
			taxableIncomePence: 9_743_004,
			reliefAtSourceContributionsPence: 0,
			reliefPence: 0
		}
	])(
		'should give $reliefPence pence to claim for contributions of $row',
		({ taxableIncomePence, reliefAtSourceContributionsPence, reliefPence }) => {
			expect(
				reliefToClaimPence({
					taxableIncomePence,
					reliefAtSourceContributionsPence,
					bands: BANDS,
					basicRateBandIndex: 0
				})
			).toBe(reliefPence);
		}
	);

	// A Scottish taxpayer, worked by hand on £1,000 of contributions. Section 192(4A) of the
	// Finance Act 2004 raises the Scottish basic rate limit and each limit above it, and leaves
	// the starter rate limit, so income taxed at 19% or 20% gives nothing to claim: £3,000 is
	// all in the starter band, and £10,000 is £3,967 at 19% and the rest at 20% either way. GOV.UK's
	// "Tax on your private pension contributions: tax relief", read 11 December 2026, gives 1%
	// up to the income taxed at 21%, 22% at 42%, 25% at 45% and 28% at 48%. £20,000 has £3,044
	// at 21%, so £1,000 moves to 20%: £10.00. £17,456 has only £500 at 21%: £5.00. £40,000 has
	// £8,908 at 42%, so £1,000 moves to 21% as well, 1% + 21%: £220.00. £80,000 adds 3% from
	// 45% to 42%: £250.00. £130,000 adds 3% from 48% to 45%: £280.00
	it.for([
		{ band: 'starter', taxableIncomePence: 300_000, reliefPence: 0 },
		{ band: 'basic', taxableIncomePence: 1_000_000, reliefPence: 0 },
		{ band: 'intermediate', taxableIncomePence: 2_000_000, reliefPence: 1000 },
		{ band: 'intermediate, by £500', taxableIncomePence: 1_745_600, reliefPence: 500 },
		{ band: 'higher', taxableIncomePence: 4_000_000, reliefPence: 22_000 },
		{ band: 'advanced', taxableIncomePence: 8_000_000, reliefPence: 25_000 },
		{ band: 'top', taxableIncomePence: 13_000_000, reliefPence: 28_000 }
	])(
		'should give $reliefPence pence to claim on £1,000 for a Scottish taxpayer in the $band band',
		({ taxableIncomePence, reliefPence }) => {
			expect(
				reliefToClaimPence({
					taxableIncomePence,
					reliefAtSourceContributionsPence: 100_000,
					bands: SCOTTISH_BANDS,
					basicRateBandIndex: 1
				})
			).toBe(reliefPence);
		}
	);
});

describe('automaticEnrolmentNote', () => {
	// Worked from section 3(1)(c) of the Pensions Act 2008, "more than", and the period figures:
	// pay at the trigger is not enrolled automatically and a penny more is. £833.33 a month is
	// under £10,000 a year but over the monthly £833, which decides. At or below the lower
	// limit the employer need not pay in either
	it.for<{
		payFrequency: PayFrequency;
		payPence: number;
		note: ReturnType<typeof automaticEnrolmentNote>;
	}>([
		{ payFrequency: 'weekly', payPence: 19_200, note: 'below-earnings-trigger' },
		{ payFrequency: 'weekly', payPence: 19_201, note: 'none' },
		{ payFrequency: 'two-weekly', payPence: 38_400, note: 'below-earnings-trigger' },
		{ payFrequency: 'two-weekly', payPence: 38_401, note: 'none' },
		{ payFrequency: 'four-weekly', payPence: 76_800, note: 'below-earnings-trigger' },
		{ payFrequency: 'four-weekly', payPence: 76_801, note: 'none' },
		{ payFrequency: 'monthly', payPence: 83_300, note: 'below-earnings-trigger' },
		{ payFrequency: 'monthly', payPence: 83_301, note: 'none' },
		{ payFrequency: 'monthly', payPence: 83_333, note: 'none' },
		{ payFrequency: 'monthly', payPence: 52_000, note: 'below-lower-limit' },
		{ payFrequency: 'monthly', payPence: 52_001, note: 'below-earnings-trigger' }
	])(
		'should give the note $note on $payPence pence of $payFrequency pay',
		({ payFrequency, payPence, note }) => {
			expect(automaticEnrolmentNote(payPence, THRESHOLDS[payFrequency])).toBe(note);
		}
	);
});
