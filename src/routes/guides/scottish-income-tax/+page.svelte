<script lang="ts">
	import type { IncomeTaxSalaryRow } from '#lib/income-tax-rates.ts';
	import { SEO } from '#lib/components/index.ts';
	import { GUIDES_PATH, SCOTTISH_INCOME_TAX_GUIDE, TAX_CODES_GUIDE } from '#lib/guides/guides.ts';
	import { scottishIncomeTaxGuide } from '#lib/guides/scottish-income-tax-guide.ts';
	import { formatChangePence, formatPence, formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { articleStructuredData } from '#lib/structured-data.ts';
	import {
		employerRatesUrl,
		RATES_LAST_CHECKED_DATE,
		shortTaxYearLabel,
		TAX_YEARS
	} from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const TAX_YEAR = TAX_YEARS[0];
	const { href: PATH, title: HEADING } = SCOTTISH_INCOME_TAX_GUIDE;
	const DESCRIPTION = `Scottish income tax rates and bands for ${TAX_YEAR.label}, who pays them, and how take-home pay in Scotland compares with the same salary in the rest of the UK.`;
	const LIST_FORMAT = new Intl.ListFormat('en-GB');

	const guide = scottishIncomeTaxGuide(TAX_YEAR);
</script>

<SEO
	title={`Scottish income tax ${shortTaxYearLabel(TAX_YEAR)}: rates, bands and take-home pay`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={articleStructuredData({
		headline: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

{#snippet ratesTable(caption: string, rows: readonly IncomeTaxSalaryRow[])}
	<table class="amounts guide-table">
		<caption>{caption}</caption>
		<thead>
			<tr>
				<th scope="col">Band</th>
				<th scope="col">Rate</th>
				<th scope="col">Salary</th>
			</tr>
		</thead>
		<tbody>
			{#each rows as row (row.name)}
				<tr>
					<th scope="row">{row.name}</th>
					<td>{formatRateBp(row.rateBp)}</td>
					<td>{row.salary}</td>
				</tr>
			{/each}
		</tbody>
	</table>
{/snippet}

<h1>{HEADING}</h1>

{#if guide.success}
	{@const figures = guide.data}
	{@const { breakEven, rise, emergency, pension } = figures}
	{@const allowance = formatWholePounds(figures.personalAllowancePence)}
	{@const higherRate = formatRateBp(figures.higherRateBp)}
	{@const nationalInsuranceRate = formatRateBp(figures.nationalInsuranceRateBp)}
	<article class="prose">
		<p class="lead">
			If you live in Scotland, the income tax on your pay uses rates and bands that the Scottish
			Parliament sets. This guide gives them, and shows what they do to take-home pay.
		</p>
		<p class="note">
			The figures are for the {TAX_YEAR.label} tax year, on rates last checked against their sources on
			{RATES_LAST_CHECKED_DATE}. This guide explains how the rules work. It is not tax advice.
		</p>

		<h2>Who pays Scottish income tax</h2>
		<p>
			You pay it if you live in Scotland. Where you work and where your employer is based do not
			matter. If you have more than one home, your main home decides it. That is usually where you
			live and spend most of your time.
		</p>
		<p>
			HMRC decides who is a Scottish taxpayer and collects the tax, and the answer holds for a whole
			tax year. Scottish rates apply to wages, pensions and most other taxable income, but not to
			savings interest or dividends.
		</p>

		<h2>Scottish income tax rates and bands for {TAX_YEAR.label}</h2>
		<p>
			Scotland has {figures.scottishRows.length} rates where the rest of the UK has
			{figures.restOfUkRows.length}. The tables give them by salary, for someone with the full
			personal allowance of {allowance}.
		</p>
		{@render ratesTable('Scotland', figures.scottishRows)}
		{@render ratesTable('England, Wales and Northern Ireland', figures.restOfUkRows)}
		<p>
			Everywhere in the UK, the allowance falls by £1 for every £2 of income above
			{formatWholePounds(figures.taperThresholdPence)}, and none is left at
			{formatWholePounds(figures.allowanceGoneAtPence)}.
		</p>

		<h2>Is income tax higher in Scotland?</h2>
		{#if breakEven !== undefined}
			<p>
				It depends on the salary. Up to {formatWholePounds(breakEven.salaryPence)} a Scottish taxpayer
				owes a little less income tax than someone on the same salary elsewhere: at most
				{formatPence(breakEven.largestSavingPence)} a year. Above that they owe more.
			</p>
		{/if}
		<p>
			The gap grows quickly once the Scottish higher rate of {higherRate} starts, above
			{formatWholePounds(figures.higherRateAbovePence)}. Elsewhere the higher rate starts above
			{formatWholePounds(figures.restOfUkHigherRateAbovePence)}. England, Wales and Northern Ireland
			have the same rates, so the comparison holds against each of them.
		</p>
		<table class="amounts guide-table">
			<caption>Take-home pay for the year</caption>
			<thead>
				<tr>
					<th scope="col">Salary</th>
					<th scope="col">In Scotland</th>
					<th scope="col">More or less than in the rest of the UK</th>
				</tr>
			</thead>
			<tbody>
				{#each figures.comparison as row (row.yearlySalaryPence)}
					<tr>
						<th scope="row">{formatWholePounds(row.yearlySalaryPence)}</th>
						<td>{formatPence(row.scottishTakeHomePence)}</td>
						<td>{formatChangePence(row.differencePence)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p>
			The table is for monthly pay with no pension and no student loan. The
			<a href="/take-home">take-home pay calculator</a> has a table of both nations at more salaries,
			under "Take-home pay at common salaries".
		</p>

		<h2>What is the same in Scotland</h2>
		<p>
			The personal allowance, National Insurance and student loan repayments are the same across the
			UK. A student loan's plan depends on who gave the loan, not on your tax code.
		</p>
		<p>
			National Insurance does not line up with the Scottish bands. Its main rate of
			{nationalInsuranceRate} runs up to {formatWholePounds(figures.upperEarningsLimitPence)} a year,
			but the Scottish higher rate starts above
			{formatWholePounds(figures.higherRateAbovePence)}. Between the two, each extra pound of pay
			loses {higherRate} to income tax and {nationalInsuranceRate} to National Insurance. A rise from
			{formatWholePounds(rise.fromSalaryPence)} to {formatWholePounds(rise.toSalaryPence)} adds
			{formatPence(rise.scottishKeptPence)} to a year's take-home pay in Scotland, and
			{formatPence(rise.restOfUkKeptPence)} elsewhere.
		</p>

		<h2>Scottish tax codes start with S</h2>
		<p>
			A Scottish taxpayer's code starts with S, such as {figures.standardCode}. It tells any
			employer, wherever it is, to use the Scottish rates.
		</p>
		<p>
			The standard emergency code is the same across the UK and has no S. If a new job puts you on {emergency.code},
			your payslips take tax at the rates for the rest of the UK until HMRC sends your S code. On a
			salary of
			{formatWholePounds(emergency.yearlySalaryPence)}, a year of that takes
			{formatPence(emergency.yearTaxPence)}, which is {formatPence(emergency.underpaidPence)} less than
			the tax owed at Scottish rates. The <a href={TAX_CODES_GUIDE.href}>tax codes guide</a>
			explains the rest of a code.
		</p>

		<h2>Pension tax relief in Scotland</h2>
		<p>
			Under relief at source, your pension provider claims tax relief at
			{formatRateBp(pension.hmrcBp)} from HMRC, whatever Scottish rate you pay. If you pay the starter
			rate of
			{formatRateBp(pension.starterRateBp)}, you keep the difference. If you pay more than the basic
			rate, you can claim the rest from HMRC, through a Self Assessment return or by contacting it:
			{LIST_FORMAT.format(
				pension.claims.map(
					({ name, rateBp }) => `${formatRateBp(rateBp)} at the ${name.toLowerCase()}`
				)
			)}. Each rate applies only up to the income you paid that rate of tax on.
		</p>
		<p>
			A contribution taken from your pay before income tax, under a net pay arrangement, needs no
			claim.
		</p>

		<h2>If you move to or from Scotland</h2>
		<p>
			Tell HMRC your new address, or you may pay tax at the wrong rate. You pay Scottish income tax
			for a tax year if you live in Scotland for longer than anywhere else in the UK in that year.
			If HMRC changes your rate, the new rate is backdated to the start of the tax year, 6 April,
			and the tax taken from your pay is adjusted to match.
		</p>

		<h2>Work out your own figures</h2>
		<p>
			In the <a href="/take-home">take-home pay calculator</a>, choose Scotland under "Where you pay
			income tax". The <a href="/year-comparison">year comparison</a> shows the same salary in two tax
			years, so you can see what a change in the Scottish bands does.
		</p>

		<h2>Sources</h2>
		<ul>
			<li>GOV.UK: <a href="https://www.gov.uk/scottish-income-tax">Income Tax in Scotland</a></li>
			<li>
				Scottish Government:
				<a href="https://www.gov.scot/publications/scottish-income-tax-rates-and-bands/">
					Scottish Income Tax: rates and bands
				</a>
			</li>
			<li>
				GOV.UK:
				<a href={employerRatesUrl(TAX_YEAR)}>Rates and thresholds for employers {TAX_YEAR.label}</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/income-tax-rates">Income Tax rates and Personal Allowances</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/tax-on-your-private-pension/pension-tax-relief">
					Tax on your private pension contributions: tax relief
				</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/tell-hmrc-change-of-details">
					Tell HMRC about a change to your personal details
				</a>
			</li>
			<li>
				HMRC's PAYE Manual:
				<a href="https://www.gov.uk/hmrc-internal-manuals/paye-manual/paye100035">
					PAYE100035, Individual records: PAYE records: Scottish income tax
				</a>, which covers who is a Scottish taxpayer and the emergency code
			</li>
		</ul>
		<p><a href={GUIDES_PATH}>All guides</a></p>
	</article>
{:else}
	<p class="failure">{guide.error}</p>
{/if}
