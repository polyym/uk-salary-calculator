<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import CoveragePoints from '#lib/components/calculator/CoveragePoints.svelte';
	import HelpTopic from '#lib/components/calculator/HelpTopic.svelte';
	import IncomeTaxRatesHelp from '#lib/components/calculator/IncomeTaxRatesHelp.svelte';
	import PayslipPoints from '#lib/components/calculator/PayslipPoints.svelte';
	import PensionHelp from '#lib/components/calculator/PensionHelp.svelte';
	import StudentLoanHelp from '#lib/components/calculator/StudentLoanHelp.svelte';
	import TaxCodeHelp from '#lib/components/calculator/TaxCodeHelp.svelte';
	import { GUIDES_PATH } from '#lib/guides/guides.ts';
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
	<p>
		Estimates for employees on National Insurance category letter A, not company directors. Not tax
		advice.
	</p>
	<div class="help-topics">
		<HelpTopic title="General points">
			<li>
				The answer is the lowest yearly salary, in whole pounds, whose year of take-home pay is at
				least 12 times the monthly amount you want.
			</li>
			<li>
				Tax can differ from month to month, so one month can fall a little short while the year
				meets the target. On monthly pay, the results say how many payslips fall short and by how
				much at most.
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
			<li>
				The <a href={GUIDES_PATH}>guides</a> explain tax codes, Scottish income tax and student loan repayments.
			</li>
		</HelpTopic>
		<IncomeTaxRatesHelp {taxYear} />
		<TaxCodeHelp {taxYear} {isScottish} />
		<StudentLoanHelp {taxYear} />
		<PensionHelp {taxYear} {isScottish} />
	</div>
</section>
