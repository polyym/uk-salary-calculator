<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { TAX_YEARS } from '#lib/tax-years.ts';

	let {
		taxYear = $bindable(),
		years = TAX_YEARS,
		id = 'tax-year',
		label = 'Tax year'
	}: {
		taxYear: TaxYear;
		years?: readonly TaxYear[];
		/** The select's id, for a form with two tax year fields */
		id?: string;
		label?: string;
	} = $props();
</script>

<div class="field">
	<label for={id}>{label}</label>
	<select {id} bind:value={taxYear}>
		{#each years as year (year.startYear)}
			<option value={year}>{year.label}</option>
		{/each}
	</select>
</div>
