<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { SCOTTISH_INCOME_TAX_GUIDE } from '#lib/guides/guides.ts';
	import { incomeTaxRateRows } from '#lib/income-tax-rates.ts';
	import { formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { employerRatesUrl } from '#lib/tax-years.ts';

	let {
		taxYear
	}: {
		/** The year whose rates the tables give */
		taxYear: TaxYear;
	} = $props();

	const nations = $derived([
		{
			id: 'rest-of-uk-rates',
			name: 'England, Wales and Northern Ireland',
			rows: incomeTaxRateRows(taxYear, false)
		},
		{ id: 'scottish-rates', name: 'Scotland', rows: incomeTaxRateRows(taxYear, true) }
	]);
</script>

<!-- A topic of the help, as HelpTopic is, holding tables in place of a list -->
<details>
	<summary><h3 class="summary-name">Income tax rates</h3></summary>
	<div class="rates">
		<p>
			The rates for the {taxYear.label} tax year. Taxable income is income above the personal allowance
			of {formatWholePounds(taxYear.personalAllowancePence)}, which is lower once adjusted net
			income passes {formatWholePounds(taxYear.taperThresholdPence)}.
		</p>
		<div class="tables">
			{#each nations as nation (nation.id)}
				<table aria-labelledby={nation.id}>
					<caption id={nation.id}>{nation.name}</caption>
					<thead>
						<tr>
							<th scope="col">Band</th>
							<th scope="col">Rate</th>
							<th scope="col">Taxable income</th>
						</tr>
					</thead>
					<tbody>
						{#each nation.rows as row (row.name)}
							<tr>
								<th scope="row">{row.name}</th>
								<td>{formatRateBp(row.rateBp)}</td>
								<td>{row.taxableIncome}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/each}
		</div>
		<p>
			Sources: GOV.UK's
			<a href={employerRatesUrl(taxYear)}>Rates and thresholds for employers {taxYear.label}</a>,
			which gives both sets, and the Scottish Government's
			<a href="https://www.gov.scot/publications/scottish-income-tax-rates-and-bands/">
				Scottish Income Tax: rates and bands
			</a>, which gives the Scottish rates and bands for each year.
		</p>
		<p>
			The guide
			<a href={SCOTTISH_INCOME_TAX_GUIDE.href}>{SCOTTISH_INCOME_TAX_GUIDE.title}</a> gives the bands by
			salary and compares take-home pay in Scotland with the rest of the UK.
		</p>
	</div>
</details>

<style>
	.rates {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		padding: 0 0 var(--space-5) var(--section-indent);
	}

	.rates p {
		max-width: var(--measure);
	}

	/* Side by side where both fit, and one under the other where they do not */
	.tables {
		display: flex;
		flex-wrap: wrap;
		align-items: start;
		gap: var(--space-5) var(--space-6);
	}

	table {
		border-collapse: collapse;
		font-size: var(--text-small);
		border: var(--edge) solid var(--rule-strong);
	}

	caption {
		padding-bottom: var(--space-2);
		font-size: var(--text-body);
		font-weight: 700;
		text-align: left;
	}

	th,
	td {
		padding: var(--space-2);
		text-align: left;
		font-variant-numeric: tabular-nums;
		vertical-align: top;
	}

	thead th {
		background: var(--surface);
		border-bottom: var(--edge) solid var(--rule-strong);
	}

	tbody tr + tr > * {
		border-top: 1px solid var(--rule);
	}

	tbody th {
		font-weight: 400;
	}

	/* The Scottish table needs the whole width of the narrowest phones */
	@media (max-width: 379px) {
		.rates {
			padding-left: 0;
		}
	}
</style>
