<script lang="ts">
	import type { TaxYear } from '#lib/tax-years.ts';
	import { takeHomeAtCommonSalaries } from '#lib/calculators/common-salaries.ts';
	import { formatPence, formatWholePounds } from '#lib/money.ts';

	let {
		taxYear
	}: {
		/** The year the table's figures are worked in */
		taxYear: TaxYear;
	} = $props();

	const NATIONS = [
		{ key: 'restOfUk', name: 'England, Wales and Northern Ireland' },
		{ key: 'scottish', name: 'Scotland' }
	] as const;

	const commonSalaries = $derived(takeHomeAtCommonSalaries(taxYear));
</script>

<section class="common-salaries" aria-labelledby="common-salaries-heading">
	<h2 id="common-salaries-heading">Take-home pay at common salaries</h2>
	{#if commonSalaries.success}
		<p>
			Take-home pay in the {taxYear.label} tax year on monthly pay, with the tax code the page works out,
			no pension and no student loan. The monthly figure is the payslip most months show.
		</p>
		<!-- The same figures twice, and the styles show the form that fits: one table with the
		     nations side by side where five columns have room, and a table for each nation, one
		     under the other, where they do not, as on a phone. A table for each, since a nation's
		     name over a group of rows in one table does not reach a screen reader as a header of
		     the figures under it. The form out of sight is not drawn at all, so a screen reader
		     meets the figures once -->
		<table class="amounts side-by-side" aria-labelledby="common-salaries-heading">
			<thead>
				<tr>
					<td></td>
					{#each NATIONS as { key, name } (key)}
						<th scope="colgroup" colspan="2">{name}</th>
					{/each}
				</tr>
				<tr>
					<th scope="col">Salary</th>
					<th scope="col">A month</th>
					<th scope="col">A year</th>
					<th scope="col">A month</th>
					<th scope="col">A year</th>
				</tr>
			</thead>
			<tbody>
				{#each commonSalaries.data as row (row.yearlySalaryPence)}
					<tr>
						<th scope="row">{formatWholePounds(row.yearlySalaryPence)}</th>
						<td>{formatPence(row.restOfUk.monthlyPence)}</td>
						<td>{formatPence(row.restOfUk.yearlyPence)}</td>
						<td>{formatPence(row.scottish.monthlyPence)}</td>
						<td>{formatPence(row.scottish.yearlyPence)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<div class="nations-stacked">
			{#each NATIONS as { key, name } (key)}
				<table class="amounts">
					<caption>{name}</caption>
					<thead>
						<tr>
							<th scope="col">Salary</th>
							<th scope="col">A month</th>
							<th scope="col">A year</th>
						</tr>
					</thead>
					<tbody>
						{#each commonSalaries.data as row (row.yearlySalaryPence)}
							<tr>
								<th scope="row">{formatWholePounds(row.yearlySalaryPence)}</th>
								<td>{formatPence(row[key].monthlyPence)}</td>
								<td>{formatPence(row[key].yearlyPence)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/each}
		</div>
	{:else}
		<p class="failure">{commonSalaries.error}</p>
	{/if}
</section>

<style>
	/* A container, so that the tables can be picked by the room the section has */
	.common-salaries {
		container-type: inline-size;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-4);
		margin-top: var(--space-7);
		padding-top: var(--space-6);
		border-top: var(--edge) solid var(--rule-strong);
	}

	.common-salaries p {
		max-width: var(--measure);
	}

	/* The rules every table of amounts shares are in app.css */
	table {
		border: var(--edge) solid var(--rule-strong);
	}

	.side-by-side {
		display: none;
	}

	.nations-stacked {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-5);
	}

	.nations-stacked table {
		width: 100%;
	}

	caption {
		padding-bottom: var(--space-2);
		font-size: var(--text-h3);
		font-weight: 700;
		line-height: var(--line-tight);
		text-align: left;
	}

	/* At very large text the three columns are wider than a phone, and an amount then breaks
	   rather than widen the page */
	.nations-stacked :is(th, td) {
		overflow-wrap: anywhere;
		white-space: normal;
	}

	/* Closer columns, so that the three fit a 320px phone */
	.nations-stacked :is(th, td):not(:first-child) {
		padding-left: var(--space-1);
	}

	.nations-stacked :is(th, td):not(:last-child) {
		padding-right: var(--space-1);
	}

	thead tr:last-child > * {
		border-bottom: var(--edge) solid var(--rule-strong);
	}

	/* A nation's name wraps, so that it does not widen its columns */
	th[scope='colgroup'] {
		white-space: normal;
		text-align: left;
	}

	/* 32rem is the width of the five columns with the first nation's name on two lines. From
	   there the table is as wide as its columns need */
	@container (min-width: 32rem) {
		.side-by-side {
			display: table;
			justify-self: start;
		}

		.nations-stacked {
			display: none;
		}
	}

	/* Roomier cells where the page has the width, so that a nation's two amounts read apart */
	@media (min-width: 1024px) {
		.side-by-side :is(th, td) {
			padding-inline: var(--space-3);
		}
	}

	/* Each nation's pair of columns is set off by a rule on its left */
	.side-by-side thead tr:first-child th,
	.side-by-side thead tr:last-child th:nth-child(2n),
	.side-by-side tbody td:nth-child(2n) {
		border-left: 1px solid var(--rule);
	}
</style>
