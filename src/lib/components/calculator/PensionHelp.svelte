<script lang="ts">
	import type { PensionThresholds, TaxYear } from '#lib/tax-years.ts';
	import { formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { reliefAtSourceSharesBp } from '#lib/payroll/pension.ts';
	import HelpTopic from './HelpTopic.svelte';

	let {
		taxYear,
		isScottish
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for who can claim more relief there */
		isScottish: boolean;
	} = $props();

	const reliefAtSourceShares = $derived(reliefAtSourceSharesBp(taxYear));
	const hmrcPercent = $derived(formatRateBp(reliefAtSourceShares.hmrcBp));
	const workerPercent = $derived(formatRateBp(reliefAtSourceShares.workerBp));
	const yearly = $derived(inPounds(taxYear.pensionThresholds.yearly));
	const monthly = $derived(inPounds(taxYear.pensionThresholds.monthly));

	function inPounds(thresholds: PensionThresholds) {
		return {
			lowerLimit: formatWholePounds(thresholds.qualifyingEarningsLowerLimitPence),
			trigger: formatWholePounds(thresholds.earningsTriggerPence),
			upperLimit: formatWholePounds(thresholds.qualifyingEarningsUpperLimitPence)
		};
	}
</script>

<HelpTopic title="Pension">
	<li>
		Net pay: the contribution comes off pay before tax, so the tax relief comes through the payslip.
		National Insurance and student loans still use the full pay.
	</li>
	<li>
		Relief at source: you pay {workerPercent} of the contribution from pay after tax, and HMRC adds
		{hmrcPercent}.
		{#if isScottish}
			A Scottish taxpayer who pays the starter rate keeps all of it. One who pays the intermediate
			rate or a higher one can claim more from HMRC, and the page shows that amount.
		{:else}
			Higher and additional rate taxpayers can claim more from HMRC, and the page shows that amount.
		{/if}
	</li>
	<li>
		A personal pension always uses relief at source, since net pay is open only to a scheme run
		through the employer.
	</li>
	<li>
		A real payslip can take more tax until HMRC changes your tax code for relief at source
		contributions.
	</li>
	<li>
		Salary sacrifice: the pay you give up comes off before tax, National Insurance and student
		loans. It cannot take your pay below the minimum wage.
	</li>
	<li>
		Automatic enrolment works on qualifying earnings: pay between {yearly.lowerLimit} and
		{yearly.upperLimit} a year, worked out each payday with the figures for that pay period, such as
		{monthly.lowerLimit} to {monthly.upperLimit} a month.
	</li>
	<li>
		At least {formatRateBp(taxYear.minimumTotalPensionContributionBp)} of qualifying earnings must go
		in, at least {formatRateBp(taxYear.minimumEmployerPensionContributionBp)} of it from the employer.
		The page does not show the employer's part.
	</li>
	<li>
		An employer enrols you automatically only when you earn more than {yearly.trigger} a year, which is
		more than {monthly.trigger} on a monthly payday. You can still ask to join.
	</li>
	<li>A scheme can round its contributions a penny differently.</li>
</HelpTopic>
