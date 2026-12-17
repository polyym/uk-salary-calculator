<script lang="ts">
	import type { PayExampleLine } from '#lib/guides/worked-example.ts';
	import { formatPence } from '#lib/money.ts';

	let {
		caption,
		lines
	}: {
		/** What the example is, such as a salary and a tax code */
		caption: string;
		/** The lines of the calculator's results table that the example shows */
		lines: readonly PayExampleLine[];
	} = $props();
</script>

<table class="amounts guide-table">
	<caption>{caption}</caption>
	<thead>
		<tr>
			<td></td>
			<th scope="col">Most months</th>
			<th scope="col">A year</th>
		</tr>
	</thead>
	<tbody>
		{#each lines as line (line.label)}
			<tr>
				<th scope="row">{line.label}</th>
				<td>{formatPence(line.monthlyPence)}</td>
				<td>{formatPence(line.yearlyPence)}</td>
			</tr>
		{/each}
	</tbody>
</table>
