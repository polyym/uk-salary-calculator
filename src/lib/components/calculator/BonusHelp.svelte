<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { formatWholePounds } from '#lib/money.ts';
	import HelpTopic from './HelpTopic.svelte';

	let {
		taxYear
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
	} = $props();
</script>

<HelpTopic title="Bonus">
	<li>
		The bonus is paid with the payday you choose. Under an ordinary tax code payroll works out tax
		on the year so far, so paydays after an early bonus can take less tax for a while. The year's
		tax is the same whichever ordinary payday carries the bonus, unless the limit of half a payday's
		pay holds tax back. A bonus on the extra payday is taxed on that payday alone and can leave the
		year overpaid.
	</li>
	<li>
		National Insurance and student loans on the bonus payday are worked out on that payday's pay
		alone.
	</li>
	<li>
		If the bonus takes the year's income over {formatWholePounds(taxYear.taperThresholdPence)}, a
		real payroll may keep your tax code until HMRC changes it.
	</li>
</HelpTopic>
