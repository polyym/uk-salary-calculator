<script lang="ts">
	import type {
		OvertimeChoice,
		OvertimeField,
		OvertimeMethod,
		OvertimeReading,
		SalaryOvertimeChoice,
		SalaryOvertimeEntries
	} from '#lib/payroll/overtime.ts';
	import type { Result } from '#lib/result.ts';
	import type { AmountPeriod } from '#lib/tax-years.ts';
	import {
		DEFAULT_HOURS_PER_WEEK_HUNDREDTHS,
		DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS
	} from '#lib/constants.ts';
	import { formatHundredths } from '#lib/money.ts';
	import { OVERTIME_METHOD_LABELS, overtimeSummary } from '#lib/option-summaries.ts';
	import { readOvertime, readSalaryOvertime } from '#lib/payroll/overtime.ts';
	import OptionSection from './OptionSection.svelte';
	import OvertimeAmountFields from './OvertimeAmountFields.svelte';
	import OvertimeHoursFields from './OvertimeHoursFields.svelte';

	let {
		isOnGrossPay,
		isOnHourlyRate,
		idPrefix
	}: {
		/** True when the pension is a percentage of gross pay, the one base the tick changes */
		isOnGrossPay: boolean;
		/**
		 * True for pay by the hour, whose typed rate overtime by hours is paid on. Otherwise the pay
		 * is a salary, and the hours a week that turn it into an hourly rate show under the rates
		 */
		isOnHourlyRate: boolean;
		/** Starts every id and radio group name, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	const METHODS: readonly OvertimeMethod[] = ['none', 'hours', 'lump-sum'];

	let method: OvertimeMethod = $state('none');
	let amountPeriod: AmountPeriod = $state('monthly');
	let isPensionable = $state(false);
	// Held here, beside the method, as each field goes when another method hides it
	let rates = $state(
		DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS.map((multiple) => ({
			hoursText: '',
			multipleText: formatHundredths(multiple)
		}))
	);
	let hoursPerWeekText = $state(formatHundredths(DEFAULT_HOURS_PER_WEEK_HUNDREDTHS));
	let amountText = $state('');
	// State, as each group comes and goes with the method; Svelte sets it back to null. Typed by
	// what this component calls rather than as the components, whose types lint cannot read from
	// a .svelte file; svelte-check still checks each against its component
	let hoursFields: {
		read: () => void;
		focus: (field: Exclude<OvertimeField, { name: 'amount' }>) => void;
	} | null = $state(null);
	let amountFields: { read: () => void; focus: () => void } | null = $state(null);
	// The first field the last read found wrong, in page order
	let wrongField: OvertimeField | undefined;

	/** Gives the fields as the visitor left them, with the hours a week, which a salary uses. */
	function entries(): SalaryOvertimeEntries {
		return {
			method,
			rates,
			amountText,
			amountPeriod,
			isPensionableTicked: isPensionable,
			isOnGrossPay,
			hoursPerWeekText
		};
	}

	/**
	 * Reads every field the method shows, so that each wrong one shows its message and every other
	 * one clears an earlier message, and notes the first wrong field, which the reading names.
	 */
	function showReading<T>(reading: OvertimeReading<T>): Result<T> {
		hoursFields?.read();
		amountFields?.read();
		wrongField = reading.success ? undefined : reading.field;
		return reading;
	}

	/**
	 * Reads the overtime on a salary, and shows a message under each wrong field or clears an
	 * earlier one.
	 * @returns What `readSalaryOvertime` gives for the fields
	 */
	export function read(): Result<SalaryOvertimeChoice | undefined> {
		return showReading(readSalaryOvertime(entries()));
	}

	/**
	 * Reads the overtime on pay by the hour as `read` does, with no hours a week, since overtime
	 * by hours is paid on the typed rate.
	 * @returns What `readOvertime` gives for the fields
	 */
	export function readOnHourlyRate(): Result<OvertimeChoice | undefined> {
		return showReading(readOvertime(entries()));
	}

	/** Moves focus to the first field the last read found wrong. */
	export function focus(): void {
		if (wrongField?.name === 'amount') {
			amountFields?.focus();
		} else if (wrongField !== undefined) {
			hoursFields?.focus(wrongField);
		}
	}
</script>

<OptionSection name="Overtime" value={overtimeSummary({ method, rates, amountText, amountPeriod })}>
	<!-- The section's row shows the name, so the legend is for a screen reader alone -->
	<fieldset class="field group">
		<legend class="visually-hidden">Overtime</legend>

		<fieldset class="field" aria-describedby="{idPrefix}overtime-method-hint">
			<legend>How it is paid</legend>
			<p class="hint" id="{idPrefix}overtime-method-hint">
				Your contract sets the real overtime rate.
			</p>
			<div class="choices stack">
				{#each METHODS as option (option)}
					<label class="choice">
						<input
							type="radio"
							name="{idPrefix}overtime-method"
							value={option}
							bind:group={method}
						/>
						{OVERTIME_METHOD_LABELS[option]}
					</label>
				{/each}
			</div>
		</fieldset>

		{#if method === 'hours'}
			<OvertimeHoursFields
				bind:this={hoursFields}
				bind:rates
				bind:hoursPerWeekText
				{isOnHourlyRate}
				{idPrefix}
			/>
		{:else if method === 'lump-sum'}
			<OvertimeAmountFields bind:this={amountFields} bind:amountText bind:amountPeriod {idPrefix} />
		{/if}

		{#if isOnGrossPay && method !== 'none'}
			<div class="field">
				<div class="choices">
					<label class="choice wide">
						<input
							type="checkbox"
							bind:checked={isPensionable}
							aria-describedby="{idPrefix}overtime-pensionable-hint"
						/>
						Overtime is pensionable
					</label>
				</div>
				<p class="hint" id="{idPrefix}overtime-pensionable-hint">
					Tick if your pension scheme counts overtime.
				</p>
			</div>
		{/if}
	</fieldset>
</OptionSection>
