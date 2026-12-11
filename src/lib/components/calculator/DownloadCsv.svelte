<script lang="ts">
	import {
		PAYSLIPS_CSV_COLUMNS,
		payslipsCsv,
		payslipsCsvFileName,
		type PayslipsCsvYear
	} from '#lib/calculators/payslips-csv.ts';
	import { DOWNLOAD_REVOKE_DELAY_MS } from '#lib/constants.ts';

	let {
		fileStem,
		years
	}: {
		/** What the file holds, in lower case with hyphens, which starts its name */
		fileStem: string;
		/** The results on the page, in the page's order: one tax year, two, or two jobs */
		years: readonly PayslipsCsvYear[];
	} = $props();

	const id = $props.id();
	const rowsOf = $derived.by(() => {
		if (years.length === 1) {
			return 'the tax year';
		}
		return years[0].jobNumber === undefined ? 'each tax year' : 'each job';
	});

	/**
	 * Saves the file by pressing a link to it that is on the page only for the press. The browser
	 * builds the file from the results it already holds, so nothing is sent.
	 */
	function download(): void {
		const url = URL.createObjectURL(
			new Blob([payslipsCsv(years)], { type: 'text/csv;charset=utf-8' })
		);
		const link = document.createElement('a');
		link.href = url;
		link.download = payslipsCsvFileName(fileStem, years);
		document.body.append(link);
		link.click();
		link.remove();
		setTimeout(() => {
			URL.revokeObjectURL(url);
		}, DOWNLOAD_REVOKE_DELAY_MS);
	}
</script>

<div class="result-block">
	<button type="button" class="button secondary" aria-describedby={id} onclick={download}>
		Download as CSV
	</button>
	<p class="note" {id}>The file is made in your browser and sent nowhere.</p>
	<div class="file-contents">
		<details>
			<summary><span class="summary-name">What the file contains</span></summary>
			<div class="details-body">
				<p>
					One row for each payday of {rowsOf}, to open in a spreadsheet or load into a data tool.
					Every file from every calculator has the same {PAYSLIPS_CSV_COLUMNS.length} columns in the same
					order, whatever you choose, so files can be joined end to end.
				</p>
				<!-- Where the table has less room than its columns need, the styles lay each row out
				     as a block, which takes its parts out of table layout. Each part states its role
				     for that, as in ResultsTable -->
				<table role="table" aria-labelledby="{id}-columns">
					<caption id="{id}-columns">The columns, in the file's order</caption>
					<thead role="rowgroup">
						<tr role="row">
							<th scope="col" role="columnheader">Column</th>
							<th scope="col" role="columnheader">Type</th>
							<th scope="col" role="columnheader">What it holds</th>
						</tr>
					</thead>
					<tbody role="rowgroup">
						{#each PAYSLIPS_CSV_COLUMNS as column (column.name)}
							<tr role="row">
								<th scope="row" role="rowheader"><code>{column.name}</code></th>
								<td class="type" role="cell">{column.type}</td>
								<td class="meaning" role="cell">
									{#each column.meaning.split('`') as part, index (index)}{#if index % 2 === 1}<code>
												{part}
											</code>{:else}{part}{/if}{/each}
								</td>
							</tr>
						{/each}
					</tbody>
				</table>
				<p>
					Do not add up a column that ends in <code>_to_date</code>. Each is a running total, and it
					starts again for each job and each tax year in the file.
				</p>
				<p>
					If you join files, first add a column of your own that names each file. Two files can both
					hold job 1 of the same tax year.
				</p>
				<p>For a program that reads the file:</p>
				<ul>
					<li>Comma-separated values with one header row (RFC 4180). No cell is empty.</li>
					<li>UTF-8 with no byte order mark. Every character is ASCII.</li>
					<li>Each line ends in CRLF, the last line too.</li>
					<li>
						An amount is pounds with two decimal places, a full stop as the decimal mark, no
						thousands separator and no pound sign. A minus sign marks a negative amount.
					</li>
					<li>
						Each job in each tax year has 12 rows on monthly pay, 13 on four-weekly, 26 on
						two-weekly and 52 on weekly, and one more where the year has an extra payday.
					</li>
					<li>
						Rows are in payday order. Two jobs writes job 1 and then job 2, and Years writes the
						earlier tax year first.
					</li>
				</ul>
			</div>
		</details>
	</div>
</div>

<style>
	/* The rows of the table become blocks where this is narrower than three columns need */
	.details-body {
		container-type: inline-size;
		gap: var(--space-4);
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
		vertical-align: top;
	}

	thead th {
		background: var(--surface);
		border-bottom: var(--edge) solid var(--rule-strong);
	}

	tbody tr + tr > * {
		border-top: 1px solid var(--rule);
	}

	/* A column's name and its type each keep to one line, and what the column holds wraps, but
	   not inside text quoted from the file, which a break would change */
	tbody th,
	.type,
	.meaning code {
		white-space: nowrap;
	}

	ul {
		display: grid;
		gap: var(--space-2);
		max-width: var(--measure);
		padding-left: var(--space-5);
	}

	li::marker {
		color: var(--ink-quiet);
	}

	/* The whole width of a phone for the table, as the help's tables of rates have */
	@media (max-width: 599px) {
		.details-body {
			padding-left: 0;
		}
	}

	/* As wide as the page on a phone, and as wide as its label from 600px, as the main button is */
	@media (min-width: 600px) {
		button {
			justify-self: start;
		}
	}

	/* A row as a block: the column's name, its type and what it holds, each on a line of its own.
	   The selectors start at the table so that they outrank the rules for a cell above */
	@container (max-width: 40rem) {
		table {
			display: block;
		}

		table caption,
		table tbody,
		table tr,
		table th,
		table td {
			display: block;
		}

		table caption {
			padding: var(--space-2);
		}

		/* The headings name nothing in a block, where each part says what it is. Still there for a
		   screen reader, which display: none would take them from */
		table thead {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
		}

		table tbody tr {
			padding: var(--space-2);
		}

		table tbody tr + tr {
			border-top: 1px solid var(--rule);
		}

		table tbody tr > * {
			padding: 0;
			border-top: 0;
		}

		/* With text enlarged a long name is wider than a phone, so there it may break */
		table tbody th {
			white-space: normal;
		}

		.type {
			color: var(--ink-quiet);
		}
	}
</style>
