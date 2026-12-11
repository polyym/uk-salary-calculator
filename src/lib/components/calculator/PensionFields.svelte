<script lang="ts">
	import type { Pension, PensionBase, PensionRelief, PensionType } from '#lib/payroll/pension.ts';
	import type { Result } from '#lib/result.ts';
	import type { AmountPeriod, TaxYear } from '#lib/tax-years.ts';
	import { formatRateBp, formatWholePounds, parsePositivePounds } from '#lib/money.ts';
	import { AMOUNT_PERIOD_LABELS, pensionSummary } from '#lib/option-summaries.ts';
	import {
		PENSION_TYPE_RULES,
		readPension,
		readPensionRate,
		reliefAtSourceSharesBp
	} from '#lib/payroll/pension.ts';
	import OptionSection from './OptionSection.svelte';
	import PensionTypeFields from './PensionTypeFields.svelte';
	import TextField from './TextField.svelte';

	// Bindable, so that a form can show a pensionable tick only when the pension is a
	// percentage of gross pay
	let {
		type = $bindable(),
		contributionKind = $bindable(),
		base = $bindable(),
		taxYear,
		idPrefix
	}: {
		type: PensionType | 'none';
		contributionKind: Pension['contribution']['kind'];
		/** The base picked, which automatic enrolment does not use */
		base: PensionBase;
		/** The year whose figures the hints give */
		taxYear: TaxYear;
		/** Starts every id and radio group name, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	const BASES: readonly { base: PensionBase; label: string }[] = [
		{ base: 'gross-pay', label: 'Gross pay' },
		{ base: 'qualifying-earnings', label: 'Qualifying earnings' }
	];

	const PERIODS: readonly AmountPeriod[] = [
		'yearly',
		'monthly',
		'four-weekly',
		'two-weekly',
		'weekly'
	];

	const reliefAtSourceShares = $derived(reliefAtSourceSharesBp(taxYear));
	const hmrcPercent = $derived(formatRateBp(reliefAtSourceShares.hmrcBp));
	const workerPercent = $derived(formatRateBp(reliefAtSourceShares.workerBp));
	const reliefAtSourceHint = $derived(
		`Under relief at source: the total paid into the pension, including the ${hmrcPercent} HMRC adds. You pay ${workerPercent} of it.`
	);
	const lowerLimit = $derived(
		formatWholePounds(taxYear.pensionThresholds.yearly.qualifyingEarningsLowerLimitPence)
	);
	const upperLimit = $derived(
		formatWholePounds(taxYear.pensionThresholds.yearly.qualifyingEarningsUpperLimitPence)
	);

	let pickedRelief: Exclude<PensionRelief, 'salary-sacrifice'> = $state('net-pay');
	let amountPeriod: AmountPeriod = $state('monthly');
	// Held here, beside the choices, as each field goes when another choice hides it
	let rateText = $state('');
	let amountText = $state('');
	// The percentage or the amount, whichever shows, and null under No pension: state, as each
	// field comes and goes with the choices above, and Svelte sets it back to null. Typed by what
	// this component calls rather than as TextField, whose type lint cannot read from a .svelte
	// file; svelte-check still checks it against TextField
	let contributionField: { read: () => void; focus: () => void } | null = $state(null);

	/**
	 * Reads the pension, and shows the message under its percentage or amount or clears an
	 * earlier one.
	 * @returns What `readPension` gives for the fields
	 */
	export function read(): Result<Pension | undefined> {
		contributionField?.read();
		return readPension({
			type,
			pickedRelief,
			contributionKind,
			rateText,
			pickedBase: base,
			amountText,
			amountPeriod
		});
	}

	/** Moves focus to the percentage or the amount, whichever shows. */
	export function focus(): void {
		contributionField?.focus();
	}
</script>

<OptionSection
	name="Pension"
	value={pensionSummary({ type, contributionKind, rateText, amountText, amountPeriod })}
>
	<!-- The section's row shows the name, so the legend is for a screen reader alone -->
	<fieldset class="field group">
		<legend class="visually-hidden">Pension</legend>

		<PensionTypeFields bind:type bind:relief={pickedRelief} {taxYear} {idPrefix} />

		{#if type !== 'none'}
			{@const rules = PENSION_TYPE_RULES[type]}
			<fieldset class="field">
				<legend>How much</legend>
				<div class="choices stack">
					<label class="choice">
						<input
							type="radio"
							name="{idPrefix}pension-contribution"
							value="percentage"
							bind:group={contributionKind}
						/>
						A percentage
					</label>
					<label class="choice">
						<input
							type="radio"
							name="{idPrefix}pension-contribution"
							value="fixed"
							bind:group={contributionKind}
						/>
						A fixed amount
					</label>
				</div>
			</fieldset>

			{#if contributionKind === 'percentage'}
				<TextField
					bind:this={contributionField}
					bind:text={rateText}
					id="{idPrefix}pension-rate"
					label="Percentage"
					hint="More than 0 and up to 100, such as 5 or 5.25. {reliefAtSourceHint}"
					parse={readPensionRate}
					inputmode="decimal"
				/>

				{#if rules.base === 'picked'}
					<fieldset class="field" aria-describedby="{idPrefix}pension-base-hint">
						<legend>Percentage of</legend>
						<p class="hint" id="{idPrefix}pension-base-hint">
							Qualifying earnings are pay between {lowerLimit} and {upperLimit} a year, worked out each
							payday.
						</p>
						<div class="choices stack">
							{#each BASES as option (option.base)}
								<label class="choice">
									<input
										type="radio"
										name="{idPrefix}pension-base"
										value={option.base}
										bind:group={base}
									/>
									{option.label}
								</label>
							{/each}
						</div>
					</fieldset>
				{/if}
			{:else}
				<TextField
					bind:this={contributionField}
					bind:text={amountText}
					id="{idPrefix}pension-amount"
					label="Amount"
					hint={reliefAtSourceHint}
					parse={parsePositivePounds}
					inputmode="decimal"
				/>

				<fieldset class="field">
					<legend>How often</legend>
					<div class="choices stack">
						{#each PERIODS as period (period)}
							<label class="choice">
								<input
									type="radio"
									name="{idPrefix}pension-period"
									value={period}
									bind:group={amountPeriod}
								/>
								{AMOUNT_PERIOD_LABELS[period]}
							</label>
						{/each}
					</div>
				</fieldset>
			{/if}
		{/if}
	</fieldset>
</OptionSection>
