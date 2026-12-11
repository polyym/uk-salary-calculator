<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import TakeHomeHelp from '#lib/components/calculator/TakeHomeHelp.svelte';

	let {
		taxYear,
		isScottish
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes, rates and rules of Scotland */
		isScottish: boolean;
	} = $props();
</script>

<!-- The page shows the take-home results for the salary it works out, so their help follows -->
<TakeHomeHelp {taxYear} {isScottish}>
	<li>
		Weekly pay is the hourly rate times the hours, to the nearest penny, and the year is 52 weeks of
		it.
	</li>
	<li>
		The page takes the hours to be the same every week, so each payday pays the same, like a salary
		paid in equal parts.
	</li>
</TakeHomeHelp>
