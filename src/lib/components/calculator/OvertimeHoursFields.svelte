<script lang="ts">
	import type { OvertimeField } from '#lib/payroll/overtime.ts';
	import {
		readRateHours,
		readRateMultiple,
		readSalaryHoursPerWeek
	} from '#lib/payroll/overtime.ts';
	import TextField from './TextField.svelte';

	let {
		rates = $bindable(),
		hoursPerWeekText = $bindable(),
		isOnHourlyRate,
		idPrefix
	}: {
		/** Each rate's texts, in page order */
		rates: { hoursText: string; multipleText: string }[];
		hoursPerWeekText: string;
		/** True for pay by the hour, which needs no hours a week to give an hourly rate */
		isOnHourlyRate: boolean;
		/** Starts every id, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	// One for each rate, in the order of DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS
	const RATE_LEGENDS: readonly string[] = ['First overtime rate', 'Second overtime rate'];

	// Typed by what this component calls rather than as TextField, whose type lint cannot read
	// from a .svelte file; svelte-check still checks each against TextField
	interface Field {
		read: () => void;
		focus: () => void;
	}

	// Every field a reading can name but the set amount
	type HoursField = Exclude<OvertimeField, { name: 'amount' }>;

	// State, as Svelte sets each back to null when its field goes
	let hoursFields: (Field | null)[] = $state([]);
	let multipleFields: (Field | null)[] = $state([]);
	let hoursPerWeekField: Field | null = $state(null);

	/**
	 * Reads every field shown, so that each wrong one shows its message and every other one clears
	 * an earlier message.
	 */
	export function read(): void {
		for (const field of [...hoursFields, ...multipleFields, hoursPerWeekField]) {
			field?.read();
		}
	}

	/** Moves focus to the field a reading names. */
	export function focus(field: HoursField): void {
		fieldNamed(field)?.focus();
	}

	function fieldNamed(field: HoursField): Field | null {
		switch (field.name) {
			case 'hours': {
				return hoursFields[field.rate];
			}
			case 'multiple': {
				return multipleFields[field.rate];
			}
			case 'hours-per-week': {
				return hoursPerWeekField;
			}
			default: {
				// Never reached: switch-exhaustiveness-check makes every field a case above
				return field;
			}
		}
	}
</script>

{#each RATE_LEGENDS as legend, index (legend)}
	<fieldset class="field rate">
		<legend>{legend}</legend>
		<TextField
			bind:this={hoursFields[index]}
			bind:text={rates[index].hoursText}
			id="{idPrefix}overtime-{index + 1}-hours"
			label="Hours a month"
			parse={() => readRateHours(rates, index)}
			inputmode="decimal"
		/>
		<TextField
			bind:this={multipleFields[index]}
			bind:text={rates[index].multipleText}
			id="{idPrefix}overtime-{index + 1}-multiple"
			label="Times your hourly pay"
			parse={() => readRateMultiple(rates[index])}
			inputmode="decimal"
		/>
	</fieldset>
{/each}

{#if !isOnHourlyRate}
	<TextField
		bind:this={hoursPerWeekField}
		bind:text={hoursPerWeekText}
		id="{idPrefix}hours-per-week"
		label="Hours a week"
		hint="Your usual hours, used to turn the salary into an hourly rate."
		parse={() => readSalaryHoursPerWeek(rates, hoursPerWeekText)}
		inputmode="decimal"
	/>
{/if}

<style>
	/* The two fields of a rate sit closer than the form's fields, under the rate's name */
	.rate {
		display: grid;
		gap: var(--space-4);
	}

	.rate > legend {
		margin-bottom: var(--space-3);
	}
</style>
