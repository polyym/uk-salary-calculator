<script lang="ts">
	import type { ResultsColumn, ResultsLine } from '#lib/calculators/results.ts';
	import type { PayFrequency } from '#lib/tax-years.ts';
	import { PERIOD_NAMES, TAKE_HOME_LABEL } from '#lib/calculators/results.ts';
	import { formatChangePence, formatPence } from '#lib/money.ts';
	import { formatPaydayDate, formatTaxPeriod } from '#lib/payroll/paydays.ts';

	let {
		columns,
		lines,
		payFrequency,
		caption,
		idPrefix
	}: {
		columns: readonly ResultsColumn[];
		lines: readonly ResultsLine[];
		/** The pay frequency the figures were worked at, which names a payday's tax week or month */
		payFrequency: PayFrequency;
		/** The table's name, which also names the region it scrolls in */
		caption: string;
		/** Starts the caption's id, so that two tables on one page have ids of their own */
		idPrefix: string;
	} = $props();

	const COLUMN_KINDS: Readonly<Record<ResultsColumn['kind'], string>> = {
		year: 'All payslips',
		payslip: 'Payslip',
		'bonus-payslip': 'Bonus payday',
		'extra-payslip': 'Extra payday',
		average: 'Average',
		change: 'Change'
	};

	// What the table needs in table layout: a column of line names and a column for each set of
	// amounts, measured with the largest pay the forms take. In less room the table is a list
	const NAMES_COLUMN_REM = 7.5;
	const AMOUNTS_COLUMN_REM = 6;
	// Beside the form on a desktop the table has this much room at least. Eight columns can need
	// more, and there the table scrolls a little sideways, which reads better than a list that wide
	const WIDEST_LIST_REM = 52;

	const listBelowRem = $derived(
		Math.min(NAMES_COLUMN_REM + AMOUNTS_COLUMN_REM * columns.length, WIDEST_LIST_REM)
	);

	/**
	 * Gives a column's place in the list a narrow screen shows: the averages come after the
	 * year and the payslips, which are the figures a reader looks for first.
	 */
	function listPlace(index: number): number {
		return columns[index].kind === 'average' ? columns.length + index : index;
	}
</script>

<!-- Where the table has less room than its columns need, the styles lay it out as a list. That
     takes its parts out of table layout, where Safari has stopped treating such parts as a
     table, so each part states its role (MDN's page on display, under accessibility). Chromium
     keeps the table without the roles, and Safari was not checked. The room the columns need
     is given as the place's font size, since em is the one length a container query reads
     from its container (CSS Containment 3, on a container query's relative units).
     With large amounts or eight columns the table can still be wider than its place, so it
     sits in a region that scrolls sideways and that the keyboard can reach. The caption's text
     is in a span that stays in view while the table scrolls under it -->
<div class="table-place" style:font-size="{listBelowRem}rem">
	<div class="table-scroll" role="region" aria-labelledby="{idPrefix}results-caption" tabindex="0">
		<table class="amounts" role="table">
			<caption id="{idPrefix}results-caption"><span>{caption}</span></caption>
			<thead role="rowgroup">
				<tr role="row">
					<td role="cell"></td>
					{#each columns as column, index (index)}
						<th scope="col" role="columnheader" style:--list-place={listPlace(index)}>
							{PERIOD_NAMES[column.period]}
							{#if column.taxYearLabel !== undefined}
								<span class="kind">{column.taxYearLabel}</span>
							{/if}
							<span class="kind">{COLUMN_KINDS[column.kind]}</span>
							{#if column.date !== undefined}
								<span class="kind">{formatPaydayDate(column.date)}</span>
							{/if}
							<!-- The payday's name and its tax week or month are a line each, so that the
							     pair does not make the column wider than its amounts -->
							{#if column.paydayNumber !== undefined && column.taxPeriod !== undefined}
								<span class="kind">Payday {column.paydayNumber}</span>
								<span class="kind">({formatTaxPeriod(payFrequency, column.taxPeriod)})</span>
							{:else if column.taxPeriod !== undefined}
								<span class="kind">Week {column.taxPeriod}</span>
							{/if}
						</th>
					{/each}
				</tr>
			</thead>
			<tbody role="rowgroup">
				{#each lines as line (line.label)}
					<tr class={{ total: line.label === TAKE_HOME_LABEL }} role="row">
						<th scope="row" role="rowheader">{line.label}</th>
						{#each line.valuesPence as valuePence, index (index)}
							<td role="cell" style:--list-place={listPlace(index)}>
								<!-- Shown in the list only, where the row's own name is out of sight. A screen
								     reader has the name from the row's header, so it skips this copy -->
								<span class="line-name" aria-hidden="true">{line.label}</span>
								{columns[index].kind === 'change'
									? formatChangePence(valuePence)
									: formatPence(valuePence)}
							</td>
						{/each}
					</tr>
				{/each}
			</tbody>
		</table>
	</div>
</div>

<style>
	/* The rules every table of amounts shares are in app.css. A container, so that the table
	   can be laid out by the room it has, and the caption's text held to the region's width */
	.table-place {
		container-type: inline-size;
		border: var(--edge) solid var(--rule-strong);
	}

	.table-scroll {
		overflow-x: auto;
	}

	table {
		width: 100%;
	}

	caption {
		padding: var(--space-3);
		font-size: var(--text-h3);
		font-weight: 700;
		line-height: var(--line-tight);
		text-align: left;
	}

	/* A caption is as wide as its table, so where the table is wider than its region the text
	   would run out of view with the columns. The span is as wide as the region at most, and
	   stays at its left edge */
	caption span {
		position: sticky;
		left: var(--space-3);
		display: block;
		max-width: calc(100cqi - 2 * var(--space-3));
	}

	th,
	td {
		vertical-align: top;
	}

	thead th,
	thead td {
		border-top: 1px solid var(--rule);
		border-bottom: var(--edge) solid var(--rule-strong);
	}

	/* The line names stay in view while the figures scroll under them. The edge marks where
	   a figure is cut, so that its last digits do not read as a smaller amount; a border
	   would stay behind, since collapsed borders belong to the table */
	tr > :first-child {
		position: sticky;
		left: 0;
		text-align: left;
		background: var(--page);
		box-shadow: inset calc(-1 * var(--edge)) 0 var(--rule-strong);
	}

	thead tr > :first-child {
		background: var(--surface);
	}

	/* Forced colours draw no box-shadow, so there the edge is a border, on a pseudo-element so
	   that it moves with the cell */
	@media (forced-colors: active) {
		tr > :first-child::after {
			content: '';
			position: absolute;
			top: 0;
			right: 0;
			bottom: 0;
			border-right: var(--edge) solid CanvasText;
		}
	}

	/* A line name wraps when the figures need the room, between its words: 6rem holds
	   "Take-home", which would otherwise break at its hyphen */
	th[scope='row'] {
		min-width: 6rem;
		white-space: normal;
	}

	/* What a column's figures are wraps before the table grows wider than its place */
	.kind {
		display: block;
		font-weight: 400;
		white-space: normal;
		color: var(--ink-quiet);
	}

	.line-name {
		display: none;
	}

	/* The line the reader came for */
	.total > * {
		font-weight: 700;
		border-top: var(--edge) solid var(--rule-strong);
		border-bottom: var(--edge) solid var(--rule-strong);
	}

	/* The list, where the place is narrower than its font size: each column is a block under its
	   heading, one line to a row. Every heading and amount is an item of one grid, put in its
	   column's block by `order`: items of the same order keep the order they have in the page,
	   which is the heading and then the lines from top to bottom. The selectors start at the
	   table so that they outrank app.css's rules for a cell */
	@container (max-width: 1em) {
		/* A list never scrolls sideways, so the region has no box here, which takes it out of
		   the keyboard's stops */
		.table-scroll {
			display: contents;
		}

		table {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}

		table thead,
		table tbody,
		table tr {
			display: contents;
		}

		/* Each line's name is in its amount's row here, so the column of names is out of sight.
		   Still there for a screen reader, which display: none would take it from */
		table tr > :first-child {
			position: absolute;
			width: 1px;
			min-width: 0;
			height: 1px;
			padding: 0;
			overflow: hidden;
			clip-path: inset(50%);
		}

		table thead th,
		table td {
			order: var(--list-place);
			padding: var(--space-1) var(--space-3);
		}

		table thead th {
			padding-block: var(--space-2);
			text-align: left;
			white-space: normal;
			border-top: var(--edge) solid var(--rule-strong);
			border-bottom: 1px solid var(--rule);
		}

		/* Each part of a heading keeps to one line where it can, and the heading breaks between
		   its parts. As inline boxes, the parts ran together in the name a screen reader reads */
		.kind {
			display: inline-block;
		}

		/* The name on the left, wrapping in the room the amount leaves, and the amount on the
		   right. An amount with no room beside the name's longest word goes under it */
		table td {
			display: flex;
			flex-wrap: wrap;
			justify-content: flex-end;
			gap: 0 var(--space-4);
		}

		.line-name {
			display: block;
			flex: 1 1 0;
			white-space: normal;
			text-align: left;
		}
	}
</style>
