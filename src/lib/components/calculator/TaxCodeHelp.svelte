<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { TAX_CODES_GUIDE } from '#lib/guides/guides.ts';
	import { formatRateBp } from '#lib/money.ts';
	import { flatRateCodes, taxCodeFromAllowance } from '#lib/payroll/tax-code.ts';
	import HelpTopic from './HelpTopic.svelte';

	let {
		taxYear,
		isScottish
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** True while Scotland is chosen, for the codes and rates of Scotland */
		isScottish: boolean;
	} = $props();

	const LIST_FORMAT = new Intl.ListFormat('en-GB');

	const fullAllowanceCode = $derived(
		taxCodeFromAllowance(taxYear.personalAllowancePence, taxYear, isScottish).label
	);
	// The standard emergency code is the same across the UK and has no S
	const emergencyCode = $derived(
		taxCodeFromAllowance(taxYear.personalAllowancePence, taxYear, false).label
	);
	const flatRates = $derived(
		LIST_FORMAT.format(
			flatRateCodes(taxYear, isScottish).map(
				({ label, rateBp }) => `${label} at ${formatRateBp(rateBp)}`
			)
		)
	);
</script>

<HelpTopic title="Tax code">
	<li>Leave the tax code field blank for the page to work out the code.</li>
	{#if isScottish}
		<li>
			A Scottish taxpayer's code starts with S, such as {fullAllowanceCode}, and uses the Scottish
			rates. With Scotland chosen, the page takes only NT, the standard emergency code and codes
			that start with S.
		</li>
		<li>
			A code that ends in W1, M1 or X is an emergency code. It works out each payday on its own, as
			if it were the first of the year. The standard emergency code is {emergencyCode} followed by W1,
			M1 or X, for the whole UK. As it has no S, its payslips take tax at the rates for England, Wales
			and Northern Ireland. The tax owed for the year is still at the Scottish rates, and the results
			show the difference. A code that starts with S and ends in W1, M1 or X uses the Scottish rates.
		</li>
	{:else}
		<li>
			{fullAllowanceCode} is an emergency code only when W1, M1 or X follows it, and such a code works
			out each payday on its own, as if it were the first of the year.
		</li>
	{/if}
	<li>
		{isScottish ? 'An SK' : 'A K'} code adds to taxable pay instead of giving free pay, and tax on any
		payday is never more than half that payday's pay.
	</li>
	<li>These codes tax all pay at one rate: {flatRates}. NT takes no tax.</li>
	{#if !isScottish}
		<li>
			A code starting with C uses Welsh rates, which in each year offered are the same as for
			England and Northern Ireland.
		</li>
		<li>
			A code starting with S uses Scottish rates. To enter one, choose Scotland under "Where you pay
			income tax".
		</li>
	{/if}
	<li>
		The guide <a href={TAX_CODES_GUIDE.href}>{TAX_CODES_GUIDE.title}</a> explains each part of a code
		and how to check yours.
	</li>
</HelpTopic>
