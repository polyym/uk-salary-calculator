<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { formatWholePounds } from '#lib/money.ts';

	let {
		taxYear
	}: {
		/** The year whose figures the items give */
		taxYear: TaxYear;
	} = $props();
</script>

<!-- Items for a help list -->
<li>
	Income tax uses the rates of the place chosen under "Where you pay income tax": Scotland, which
	has its own rates and bands, or England, Wales and Northern Ireland, which share theirs. The one
	exception is a Scottish taxpayer's payslips on the standard emergency code, which has no S: they
	take tax at the rates for England, Wales and Northern Ireland. If you have more than one home,
	choose where your main home is. National Insurance and student loan repayments are the same across
	the UK.
</li>
<li>
	The figures are for employees on National Insurance category letter A. They are not for company
	directors.
</li>
<li>
	Employees under 21 and apprentices under 25 pay the same National Insurance as letter A. Their
	employers pay none on pay up to {formatWholePounds(taxYear.yearlyUpperSecondaryThresholdPence)} a year.
</li>
