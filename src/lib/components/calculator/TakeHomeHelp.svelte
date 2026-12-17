<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TaxYear } from '#lib/tax-years.ts';
	import { GUIDES_PATH } from '#lib/guides/guides.ts';
	import { formatWholePounds } from '#lib/money.ts';
	import { taxCodeFromAllowance } from '#lib/payroll/tax-code.ts';
	import BonusHelp from './BonusHelp.svelte';
	import CoveragePoints from './CoveragePoints.svelte';
	import HelpTopic from './HelpTopic.svelte';
	import IncomeTaxRatesHelp from './IncomeTaxRatesHelp.svelte';
	import OvertimeHelp from './OvertimeHelp.svelte';
	import PayslipPoints from './PayslipPoints.svelte';
	import PensionHelp from './PensionHelp.svelte';
	import StudentLoanHelp from './StudentLoanHelp.svelte';
	import TaxCodeHelp from './TaxCodeHelp.svelte';

	let {
		taxYear,
		isScottish,
		children,
		taxCodePoint
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes, rates and rules of Scotland */
		isScottish: boolean;
		/** List items about the page's own figures, shown before these */
		children?: Snippet;
		/**
		 * The list item on the code a blank field gives, for a page that builds its codes another
		 * way; one job's point when left out
		 */
		taxCodePoint?: Snippet;
	} = $props();

	const fullAllowanceCode = $derived(
		taxCodeFromAllowance(taxYear.personalAllowancePence, taxYear, isScottish).label
	);
</script>

<section class="help" aria-labelledby="help-heading">
	<h2 id="help-heading">How the figures are worked out</h2>
	<p>
		Estimates for employees on National Insurance category letter A, not company directors. Not tax
		advice.
	</p>
	<div class="help-topics">
		<HelpTopic title="General points">
			{@render children?.()}
			{#if taxCodePoint === undefined}
				<li>
					With the tax code field blank, payslips use {fullAllowanceCode}, or a lower code ending in
					T once the year's adjusted net income, the extra payday included, passes
					{formatWholePounds(taxYear.taperThresholdPence)}. A pension contribution lowers that
					income. A real payslip can keep its code until HMRC changes it.
				</li>
			{:else}
				{@render taxCodePoint()}
			{/if}
			<PayslipPoints />
			<li>
				Some tax years have 53 weekly, 27 two-weekly or 14 four-weekly paydays, and the date of a
				payday shows whether yours does. The extra payday pays the same share of the salary as any
				other, so that year pays more than the salary and its averages sit about one payday's share
				higher. With a code that gives free pay, such as {fullAllowanceCode}, the extra payday also
				has free pay of its own, which leaves some tax unpaid, and HMRC may collect it.
			</li>
			<CoveragePoints {taxYear} />
			<li>
				The <a href={GUIDES_PATH}>guides</a> explain tax codes, Scottish income tax and student loan repayments.
			</li>
		</HelpTopic>
		<IncomeTaxRatesHelp {taxYear} />
		<TaxCodeHelp {taxYear} {isScottish} />
		<StudentLoanHelp {taxYear}>
			<li>
				With a payday date, the page takes each payday as paid on its usual date. On weekly,
				two-weekly or four-weekly pay, a payday on Sunday 5 April 2026 is the extra payday of 2025
				to 2026, week 53, 54 or 56. A payroll that pays it on Tuesday 7 April 2026 works the loan on
				2026 to 2027 figures, so Plan 5 is repaid on it, though the page takes no Plan 5 repayment
				there.
			</li>
			<li>
				Where the year has an extra payday, the page works it like any other, against the usual
				weekly, two-weekly or four-weekly threshold.
			</li>
		</StudentLoanHelp>
		<PensionHelp {taxYear} {isScottish} />
		<BonusHelp {taxYear} />
		<OvertimeHelp />
	</div>
</section>
