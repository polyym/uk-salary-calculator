<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import CoveragePoints from '#lib/components/calculator/CoveragePoints.svelte';
	import HelpTopic from '#lib/components/calculator/HelpTopic.svelte';
	import IncomeTaxRatesHelp from '#lib/components/calculator/IncomeTaxRatesHelp.svelte';
	import PayslipPoints from '#lib/components/calculator/PayslipPoints.svelte';
	import PensionHelp from '#lib/components/calculator/PensionHelp.svelte';
	import StudentLoanHelp from '#lib/components/calculator/StudentLoanHelp.svelte';
	import TaxCodeHelp from '#lib/components/calculator/TaxCodeHelp.svelte';
	import { formatWholePounds } from '#lib/money.ts';
	import { taxCodeFromAllowance } from '#lib/payroll/tax-code.ts';

	let {
		taxYear,
		isScottish
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes, rates and rules of Scotland */
		isScottish: boolean;
	} = $props();

	const fullAllowanceCode = $derived(
		taxCodeFromAllowance(taxYear.personalAllowancePence, taxYear, isScottish).label
	);
</script>

<!-- Not TakeHomeHelp, whose points on the payday date and help on bonus and overtime this page
     would need a flag to leave out -->
<section class="help" aria-labelledby="help-heading">
	<h2 id="help-heading">How the figures are worked out</h2>
	<div class="help-topics">
		<HelpTopic title="General points" isOpen>
			<li>
				The answer is the lowest yearly salary, in whole pounds, whose year of take-home pay is at
				least 12 times the monthly amount you want.
			</li>
			<li>
				Tax moves by a few pence from month to month, so one month can fall a little short while the
				year meets the target. On monthly pay, the results name any such month.
			</li>
			<li>
				The search uses a year with no extra payday. Some tax years have 53 weekly, 27 two-weekly or
				14 four-weekly paydays, and in such a year the same salary pays one more payday's share.
			</li>
			<li>
				A tax code you enter stays the same at every salary. With the field blank, the code follows
				the salary: {fullAllowanceCode}, or a lower code ending in T once the year's adjusted net
				income passes {formatWholePounds(taxYear.taperThresholdPence)}. A pension contribution
				lowers that income. A real payslip can keep its code until HMRC changes it.
			</li>
			<PayslipPoints />
			<CoveragePoints {taxYear} />
		</HelpTopic>
		<IncomeTaxRatesHelp {taxYear} />
		<TaxCodeHelp {taxYear} {isScottish} />
		<StudentLoanHelp {taxYear} />
		<PensionHelp {taxYear} {isScottish} />
	</div>
</section>
