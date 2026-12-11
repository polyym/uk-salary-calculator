<script lang="ts">
	import type { Result } from '#lib/result.ts';
	import type { AmountPeriod } from '#lib/tax-years.ts';
	import { parsePounds } from '#lib/money.ts';
	import { AMOUNT_PERIOD_LABELS } from '#lib/option-summaries.ts';
	import TextField from './TextField.svelte';

	let {
		amountText = $bindable(),
		amountPeriod = $bindable(),
		idPrefix
	}: {
		amountText: string;
		amountPeriod: AmountPeriod;
		/** Starts every id and radio group name, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	const PERIODS: readonly AmountPeriod[] = ['yearly', 'monthly', 'weekly'];

	// Typed by what this component calls rather than as TextField, whose type lint cannot read
	// from a .svelte file; svelte-check still checks it against TextField
	let amountField: { read: () => Result<number>; focus: () => void };

	/** Reads the amount, and shows its message under the field or clears an earlier one. */
	export function read(): void {
		amountField.read();
	}

	/** Moves focus to the amount. */
	export function focus(): void {
		amountField.focus();
	}
</script>

<TextField
	bind:this={amountField}
	bind:text={amountText}
	id="{idPrefix}overtime-amount"
	label="Amount"
	parse={parsePounds}
	inputmode="decimal"
/>

<fieldset class="field">
	<legend>How often</legend>
	<div class="choices">
		{#each PERIODS as period (period)}
			<label class="choice">
				<input
					type="radio"
					name="{idPrefix}overtime-period"
					value={period}
					bind:group={amountPeriod}
				/>
				{AMOUNT_PERIOD_LABELS[period]}
			</label>
		{/each}
	</div>
</fieldset>
