<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import TakeHomeHelp from '#lib/components/calculator/TakeHomeHelp.svelte';
	import { formatWholePounds } from '#lib/money.ts';
	import { flatRateCodes } from '#lib/payroll/tax-code.ts';

	let {
		taxYear,
		isScottish
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes, rates and rules of Scotland */
		isScottish: boolean;
	} = $props();

	const CHOICE_FORMAT = new Intl.ListFormat('en-GB', { type: 'disjunction' });

	// Such as "BR, D0 or D1"
	const flatRateLabels = $derived(
		CHOICE_FORMAT.format(flatRateCodes(taxYear, isScottish).map(({ label }) => label))
	);
</script>

<!-- The page shows the take-home results for each job, so their help follows -->
<TakeHomeHelp {taxYear} {isScottish}>
	<li>
		One personal allowance covers both jobs, and it usually goes to the job that pays most. The
		other job usually gets {flatRateLabels}.
	</li>
	{#if isScottish}
		<li>
			No tax code charges the Scottish starter rate. When the other job's pay starts in the starter
			band, the page gives it SBR, which takes the basic rate, and the tax owed for the year shows
			what the payslips took above it.
		</li>
	{/if}
	<li>
		Each job takes National Insurance on its own pay. The page takes the employers to be different
		and unconnected. When one employer, or employers that are linked, pay both jobs, National
		Insurance may be worked on the two jobs together.
	</li>
	<li>
		There is a yearly limit on the National Insurance one person pays across jobs. You may be able
		to get some back after the year, or to apply to defer it.
	</li>
	<li>
		Each job takes student loan repayments on its own pay. If you fill in a Self Assessment return,
		repayments are worked on your total income for the year, less what your payslips have already
		taken.
	</li>
	<li>
		A pension pays no National Insurance and no student loan, but is taxed with its own tax code.
	</li>
	<li>The tax owed for the year uses one allowance and one set of bands across both jobs.</li>

	{#snippet taxCodePoint()}
		<li>
			With both tax code fields blank, the job that pays more takes the code for the whole
			allowance, and the other job {flatRateLabels}. When the job that pays more earns less than the
			allowance, its code ends in T and the other job takes what is left in a code ending in L. Once
			both jobs' adjusted net income for the year, added up, passes
			{formatWholePounds(taxYear.taperThresholdPence)}, the allowance is lower and the code of the
			job that pays more ends in T. A pension contribution lowers that income. A real payslip can
			keep its code until HMRC changes it. With one code entered, the other job keeps the code it
			would have with both left blank.
		</li>
	{/snippet}
</TakeHomeHelp>
