<script lang="ts">
	import type { TaxCode } from '#lib/payroll/tax-code.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import { taxCodeSummary } from '#lib/option-summaries.ts';
	import { readTaxCode } from '#lib/payroll/tax-code.ts';
	import OptionSection from './OptionSection.svelte';
	import TextField from './TextField.svelte';

	let {
		taxYears,
		isScottish,
		idPrefix
	}: {
		/** The years the code is for, whose bands each D code is checked against */
		taxYears: readonly TaxYear[];
		/** True while Scotland is chosen, which the code is checked against */
		isScottish: boolean;
		/** Starts the field's id, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	// Typed by what this component calls rather than as TextField, whose type lint cannot
	// read from a .svelte file; svelte-check still checks it against TextField
	let field: { read: () => Result<TaxCode | undefined>; focus: () => void };
	let text = $state('');

	// The standard emergency code has no S, in Scotland too
	const examples = $derived(isScottish ? 'S1257L or 1257L M1' : '1257L or 1257L M1');

	/**
	 * Reads the tax code and checks it against the tax years and the nation chosen, and shows its
	 * message under the field or clears an earlier one.
	 * @returns The code; undefined for a blank field; or the message
	 */
	export function read(): Result<TaxCode | undefined> {
		return field.read();
	}

	/** Moves focus to the field. */
	export function focus(): void {
		field.focus();
	}
</script>

<OptionSection name="Tax code" value={taxCodeSummary(text)}>
	<!-- Codes are letters and digits, so the full keyboard, in capitals, with no corrections -->
	<TextField
		bind:this={field}
		bind:text
		id="{idPrefix}tax-code"
		label="Tax code"
		hint="Optional. As it appears on your payslip, such as {examples}. Leave it blank for the page to work out the code."
		parse={(typed: string) => readTaxCode(typed, taxYears, isScottish)}
		inputmode="text"
		autocomplete="off"
		spellcheck="false"
		autocapitalize="characters"
	/>
</OptionSection>
