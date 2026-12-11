<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import TakeHomeHelp from '#lib/components/calculator/TakeHomeHelp.svelte';

	let {
		taxYear,
		isScottish
	}: {
		/** The later of the two years compared, whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes, rates and rules of Scotland */
		isScottish: boolean;
	} = $props();
</script>

<!-- The page shows the take-home results for each year, so their help follows -->
<TakeHomeHelp {taxYear} {isScottish}>
	<li>
		Each year uses its own rates and thresholds. The change is the later year's figure less the
		earlier year's.
	</li>
	<li>
		One payday date can give one year an extra payday and not the other, and that year's yearly
		figures are about one payslip higher.
	</li>
	<li>Plan 5 repayments began on 6 April 2026, so an earlier year takes none.</li>
</TakeHomeHelp>
