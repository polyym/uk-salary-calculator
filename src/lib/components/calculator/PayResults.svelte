<script lang="ts">
	import type { PayResults } from '#lib/calculators/results.ts';
	import type { PayrollInput } from '#lib/payroll/payroll.ts';
	import { grossPayShares } from '#lib/calculators/pay-shares.ts';
	import { PERIOD_NAMES } from '#lib/calculators/results.ts';
	import { formatPence } from '#lib/money.ts';
	import { AMOUNT_PERIOD_LABELS } from '#lib/option-summaries.ts';
	import { formatTaxPeriods } from '#lib/payroll/paydays.ts';
	import PayShares from './PayShares.svelte';
	import ResultsTable from './ResultsTable.svelte';

	let {
		input,
		results,
		isPlan5BeforeRepayments,
		idPrefix = '',
		name,
		headingLevel = 2
	}: {
		/** The inputs the results were worked from; the results show only these */
		input: Pick<
			PayrollInput,
			'yearlySalaryPence' | 'payFrequency' | 'taxYear' | 'taxCode' | 'isScottish'
		>;
		results: PayResults;
		/** True when Plan 5 is ticked in a year before its repayments began */
		isPlan5BeforeRepayments: boolean;
		/** Starts every id the results set, so that two sets of results on one page differ */
		idPrefix?: string;
		/** Starts each heading and the table's name, such as a tax year, when a page shows two */
		name?: string;
		/** 3 when the results sit under a heading of the page's own */
		headingLevel?: 2 | 3;
	} = $props();

	const headingTag = $derived(`h${String(headingLevel)}`);
	const frequencyName = $derived(PERIOD_NAMES[input.payFrequency].toLowerCase());
	const shares = $derived(grossPayShares(results.year, results.lines));
	// Only the extra payslip's column has a date, whether or not the bonus is paid with it
	const hasExtraPayday = $derived(results.columns.some(({ date }) => date !== undefined));
	const taxHeldBackText = $derived(formatTaxPeriods(input.payFrequency, results.taxHeldBackOn));
	const pensionThresholds = $derived(input.taxYear.pensionThresholds[input.payFrequency]);
</script>

<section class="summary-panel" aria-labelledby="{idPrefix}results-heading">
	<svelte:element this={headingTag} id="{idPrefix}results-heading">
		{name === undefined ? 'Your take-home pay' : `${name}: take-home pay`}
	</svelte:element>
	<!-- The first figure is the payslip most paydays show, so a bonus payday or an extra payday
	     takes home more than it says -->
	<div class="summary-figures">
		<p class="figure-main">
			<strong>{formatPence(results.payslip.takeHomePence)}</strong>
			<span class="per">{AMOUNT_PERIOD_LABELS[input.payFrequency].toLowerCase()}</span>
		</p>
		<p class="figure-second">
			<strong>{formatPence(results.year.takeHomePence)}</strong>
			<span class="per">a year</span>
		</p>
	</div>
	<p class="summary-line">
		{formatPence(input.yearlySalaryPence)} a year, paid {frequencyName}, in the
		{input.taxYear.label} tax year.
		{#if input.taxCode === undefined}
			Payslips use tax code {results.taxCode.label}, worked out by the page.
		{:else}
			Payslips use tax code {results.taxCode.label}, the code you entered.
		{/if}
		{#if results.isScottishOnRestOfUkBands}
			The code has no S, so payslips take income tax at the rates for England, Wales and Northern
			Ireland. The tax owed for the year is at the rates for Scotland.
		{:else}
			Income tax is at the rates for
			{input.isScottish === true ? 'Scotland' : 'England, Wales and Northern Ireland'}.
		{/if}
	</p>
</section>

<!-- A year with no pay has no shares to show -->
{#if shares.length > 0}
	<PayShares {shares} {idPrefix} {name} {headingLevel} />
{/if}

<!-- The notes say how to read the table, so they sit close under it -->
<div class="result-block">
	<ResultsTable
		columns={results.columns}
		lines={results.lines}
		payFrequency={input.payFrequency}
		caption={name === undefined
			? 'Pay and deductions by period'
			: `${name}: pay and deductions by period`}
		{idPrefix}
	/>

	{#if hasExtraPayday}
		<p class="note">
			This tax year has an extra payday, so the yearly figures add up one more payslip than usual.
		</p>
	{/if}
	{#if !results.taxCode.isCumulative}
		<p class="note">
			Tax code {results.taxCode.label} works out each payday on its own, as if it were the first payday
			of the tax year, so nothing carries from one payday to the next.
		</p>
	{/if}
	{#if results.taxCode.isWelsh}
		<p class="note">
			The C at the start of the code means Welsh rates. In the {input.taxYear.label} tax year the Welsh
			rates and bands are the same as those for England and Northern Ireland, so the C changes no figure.
		</p>
	{/if}
	{#if results.taxHeldBackOn.length > 0}
		<p class="note">
			The law stops income tax taking more than half of a payday's pay, so the payslips for
			{taxHeldBackText} take less tax than the code works out.
		</p>
	{/if}
	{#if results.hasEarlyBonus}
		<p class="note">
			Payroll works out tax on the year so far, so the paydays after an early bonus can take less
			tax than usual, or give some back, for a while.
		</p>
	{/if}
	{#if results.automaticEnrolmentNote === 'below-earnings-trigger'}
		<p class="note">
			No payday pays more than {formatPence(pensionThresholds.earningsTriggerPence)}, so an employer
			does not have to enrol you in its pension automatically. You can still ask to join.
		</p>
	{:else if results.automaticEnrolmentNote === 'below-lower-limit'}
		<p class="note">
			No payday pays more than {formatPence(pensionThresholds.qualifyingEarningsLowerLimitPence)},
			so an employer does not have to enrol you in its pension automatically. You can still ask to
			join, but the employer does not have to pay in.
		</p>
	{/if}
	{#if isPlan5BeforeRepayments}
		<p class="note">
			Plan 5 repayments began on 6 April 2026, so this tax year takes nothing for Plan 5.
		</p>
	{/if}
</div>
