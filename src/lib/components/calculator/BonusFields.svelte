<script lang="ts">
	import type { Bonus } from '#lib/payroll/bonus.ts';
	import type { PayCalendar } from '#lib/payroll/paydays.ts';
	import type { Result } from '#lib/result.ts';
	import type { PayFrequency } from '#lib/tax-years.ts';
	import { bonusSummary } from '#lib/option-summaries.ts';
	import { isBonusPaydayNeeded, readBonus, readBonusAmount } from '#lib/payroll/bonus.ts';
	import { formatPaydayDate, formatTaxPeriod, pickedPaydayNumber } from '#lib/payroll/paydays.ts';
	import OptionSection from './OptionSection.svelte';
	import TextField from './TextField.svelte';

	let {
		calendar,
		payFrequency,
		isOnGrossPay,
		idPrefix
	}: {
		/** The paydays the form's pay frequency, tax year and payday date give */
		calendar: PayCalendar;
		payFrequency: PayFrequency;
		/** True when the pension is a percentage of gross pay, the one base the tick changes */
		isOnGrossPay: boolean;
		/** Starts every id, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	let amountText = $state('');
	// Kept when the list loses the payday, so that the pick returns if a later change brings
	// that payday back
	let pick: number | 'extra' | undefined = $state();
	let isPensionable = $state(false);
	// Typed by what this component calls rather than as TextField, whose type lint cannot
	// read from a .svelte file; svelte-check still checks it against TextField
	let amountField: { read: () => void; focus: () => void };

	const ordinaryPaydays = $derived(calendar.tableNumbers.length);
	const paydayNumber = $derived(pickedPaydayNumber(calendar, pick));
	const isPaydayListShown = $derived(isBonusPaydayNeeded(amountText));

	/**
	 * Reads the bonus, and shows the message under its amount or clears an earlier one.
	 * @returns What `readBonus` gives for the fields
	 */
	export function read(): Result<Bonus | undefined> {
		amountField.read();
		return readBonus({
			amountText,
			paydayNumber,
			isPensionableTicked: isPensionable,
			isOnGrossPay
		});
	}

	/** Moves focus to the amount. */
	export function focus(): void {
		amountField.focus();
	}
</script>

<OptionSection name="Bonus" value={bonusSummary(amountText)}>
	<TextField
		bind:this={amountField}
		bind:text={amountText}
		id="{idPrefix}bonus"
		label="Bonus"
		hint="Optional. One payment in the year, before tax."
		parse={readBonusAmount}
		inputmode="decimal"
	/>

	{#if isPaydayListShown}
		<div class="field">
			<label for="{idPrefix}bonus-payday">Paid with</label>
			<select
				id="{idPrefix}bonus-payday"
				bind:value={
					() => paydayNumber,
					(value: number) => {
						pick = value > ordinaryPaydays ? 'extra' : value;
					}
				}
			>
				{#each calendar.tableNumbers as tableNumber, index (tableNumber)}
					<option value={index + 1}>
						Payday {index + 1} ({formatTaxPeriod(payFrequency, tableNumber)})
					</option>
				{/each}
				{#if calendar.extraPayday !== undefined}
					<option value={ordinaryPaydays + 1}>
						Extra payday ({formatTaxPeriod(payFrequency, calendar.extraPayday.weekNumber)},
						{formatPaydayDate(calendar.extraPayday.date)})
					</option>
				{/if}
			</select>
		</div>
	{/if}

	{#if isOnGrossPay}
		<div class="field">
			<div class="choices">
				<label class="choice wide">
					<input
						type="checkbox"
						bind:checked={isPensionable}
						aria-describedby="{idPrefix}bonus-pensionable-hint"
					/>
					Bonus is pensionable
				</label>
			</div>
			<p class="hint" id="{idPrefix}bonus-pensionable-hint">
				Tick if your pension scheme counts bonuses.
			</p>
		</div>
	{/if}
</OptionSection>
