<script lang="ts">
	import type { YearSummary } from '#lib/calculators/results.ts';
	import { formatPence, formatRateBp } from '#lib/money.ts';

	let {
		summary,
		hasTypedTaxCode,
		idPrefix = '',
		name,
		headingLevel = 2
	}: {
		summary: YearSummary;
		hasTypedTaxCode: boolean;
		/** Starts every id the sections set, so that two years' sections on one page differ */
		idPrefix?: string;
		/** Starts each heading, such as a tax year, when a page shows two */
		name?: string;
		/** 3 when the sections sit under a heading of the page's own */
		headingLevel?: 2 | 3;
	} = $props();

	const headingTag = $derived(`h${String(headingLevel)}`);
	const differenceText = $derived(formatPence(Math.abs(summary.taxDifferencePence)));
</script>

<section class="result-block" aria-labelledby="{idPrefix}tax-owed-heading">
	<svelte:element this={headingTag} id="{idPrefix}tax-owed-heading">
		{name === undefined ? 'Tax owed for the year' : `${name}: tax owed for the year`}
	</svelte:element>
	{#if summary.taxDifferencePence > 0}
		<p>
			Underpaid: {differenceText}. Payslips take {differenceText} less than the tax owed for the year.
			HMRC may collect it after the year ends, through a tax calculation letter (P800) or a Simple Assessment
			letter sent between June and the end of November, or may leave a small amount alone.
		</p>
	{:else if summary.taxDifferencePence < 0}
		<p>
			Overpaid: {differenceText}. Payslips take {differenceText} more than the tax owed for the year.
			HMRC may repay it after the year ends, through a tax calculation letter (P800) or a Simple Assessment
			letter sent between June and the end of November, or may leave a small amount alone.
		</p>
	{/if}
	{#if hasTypedTaxCode}
		<p class="note">
			A tax code you enter can hold things this page does not see, such as benefits, untaxed income,
			Marriage Allowance or tax owed from an earlier year. The tax owed for the year is worked on
			this pay alone.
		</p>
	{/if}
	<dl>
		<dt>Personal allowance</dt>
		<dd>{formatPence(summary.taxOwed.personalAllowancePence)}</dd>
		{#each summary.taxOwed.bands as band (band.rateBp)}
			<dt>Tax at {formatRateBp(band.rateBp)} on {formatPence(band.taxableIncomePence)}</dt>
			<dd>{formatPence(band.taxPence)}</dd>
		{/each}
		<dt class="total">Total tax</dt>
		<dd class="total">{formatPence(summary.taxOwed.taxPence)}</dd>
		{#if summary.reliefToClaimPence > 0}
			<dt>Pension tax relief to claim</dt>
			<dd>{formatPence(summary.reliefToClaimPence)}</dd>
		{/if}
	</dl>
	{#if hasTypedTaxCode && summary.reliefToClaimPence > 0}
		<p class="note">HMRC may already give this relief through your tax code.</p>
	{/if}
</section>

<!-- A section of its own, as a loan is not tax -->
{#if summary.isLoanRefundPossible}
	<section class="result-block" aria-labelledby="{idPrefix}loan-refund-heading">
		<svelte:element this={headingTag} id="{idPrefix}loan-refund-heading">
			{name === undefined ? 'Student loans for the year' : `${name}: student loans for the year`}
		</svelte:element>
		<p>
			Payslips take repayments for a loan in this tax year, but the year's pay is below the yearly
			threshold they are worked on. After the tax year ends you can ask the Student Loans Company
			for a refund.
		</p>
	</section>
{/if}

<style>
	/* A ruled list that ends where the prose ends, so the column has two right edges and no more */
	dl {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		max-width: var(--measure);
		border-top: var(--edge) solid var(--rule-strong);
	}

	dt,
	dd {
		padding-block: var(--space-2);
		border-bottom: 1px solid var(--rule);
	}

	dd {
		padding-left: var(--space-4);
		text-align: right;
		font-variant-numeric: tabular-nums;
	}

	/* The relief to claim comes after the total, so the total is marked by its own rule and not
	   by being last */
	.total {
		font-weight: 700;
		border-bottom: var(--edge) solid var(--rule-strong);
	}
</style>
