<script lang="ts">
	import type { PayFrequency } from '#lib/tax-years.ts';
	import { PAY_FREQUENCIES, PERIOD_NAMES } from '#lib/calculators/results.ts';

	let {
		payFrequency = $bindable(),
		idPrefix
	}: {
		payFrequency: PayFrequency;
		/** Starts the radio group's name, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();
</script>

<fieldset class="field">
	<legend>Paid</legend>
	<div class="choices">
		{#each PAY_FREQUENCIES as frequency (frequency)}
			<label class="choice">
				<input
					type="radio"
					name="{idPrefix}pay-frequency"
					value={frequency}
					bind:group={payFrequency}
				/>
				{PERIOD_NAMES[frequency]}
			</label>
		{/each}
	</div>
</fieldset>
