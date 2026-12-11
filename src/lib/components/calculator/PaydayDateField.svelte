<script lang="ts">
	import type { Result } from '#lib/result.ts';
	import type { PayFrequency } from '#lib/tax-years.ts';
	import { LATEST_PAYDAY_DATE } from '#lib/constants.ts';
	import { PAYDAY_DATE_MESSAGE } from '#lib/errors.ts';

	let {
		payFrequency,
		idPrefix
	}: {
		/** The form's pay frequency. Monthly pay never has an extra payday, so the field hides */
		payFrequency: PayFrequency;
		/** Starts every id, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	// Held here rather than only in the input, so that the date stays while monthly pay hides it
	let text = $state('');
	let error = $state('');
	// State, as the field comes and goes with the pay frequency; Svelte sets it back to null
	let input: HTMLInputElement | null = $state(null);

	/**
	 * Gives the payday typed, without checking it or showing a message, so that a form can find
	 * the year's paydays while the visitor types.
	 * @returns The date as YYYY-MM-DD; or undefined while the field is blank, and while it holds a
	 *   year past 9999, which `read()` turns away
	 */
	export function paydayDate(): string | undefined {
		if (text === '' || input?.validity.rangeOverflow === true) {
			return undefined;
		}
		return text;
	}

	/**
	 * Checks the date, and shows the message under the field or clears an earlier one.
	 * @returns Success with no value, or the message for part of a date or a year past 9999
	 */
	export function read(): Result<undefined> {
		// A part-filled date reaches the page as an empty value, so only the field can tell
		const validity = input?.validity;
		error =
			validity !== undefined && (validity.badInput || validity.rangeOverflow)
				? PAYDAY_DATE_MESSAGE
				: '';
		return error === '' ? { success: true, data: undefined } : { success: false, error };
	}

	/** Moves focus to the field. */
	export function focus(): void {
		input?.focus();
	}
</script>

{#if payFrequency !== 'monthly'}
	<div class="field">
		<label for="{idPrefix}payday">A payday</label>
		<p class="hint" id="{idPrefix}payday-hint">
			Optional. Any past or future payday will do, on its usual date rather than a day it moved to
			for a weekend or bank holiday. Some years have an extra payday, and the date shows whether the
			year you choose has one. Leave the field blank to leave the extra payday out.
		</p>
		<input
			id="{idPrefix}payday"
			type="date"
			max={LATEST_PAYDAY_DATE}
			bind:value={text}
			bind:this={input}
			aria-invalid={error !== ''}
			aria-describedby="{idPrefix}payday-hint {idPrefix}payday-error"
		/>
		<!-- On the page while empty too, as a screen reader may miss an alert that arrives already
		     holding its message -->
		<p class="error" id="{idPrefix}payday-error" role="alert">{error}</p>
	</div>
{/if}
