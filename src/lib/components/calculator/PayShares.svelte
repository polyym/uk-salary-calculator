<script lang="ts">
	import type { PayShare } from '#lib/calculators/pay-shares.ts';
	import { formatPence, formatShareBp } from '#lib/money.ts';

	let {
		shares,
		idPrefix,
		name,
		headingLevel
	}: {
		/** The parts of a year's gross pay, as `grossPayShares` gives them, and at least one */
		shares: readonly PayShare[];
		/** Starts the heading's id, so that two breakdowns on one page differ */
		idPrefix: string;
		/** Starts the heading, such as a tax year, when a page shows two */
		name?: string;
		headingLevel: 2 | 3;
	} = $props();
</script>

<section class="result-block" aria-labelledby="{idPrefix}shares-heading">
	<svelte:element this={`h${String(headingLevel)}`} id="{idPrefix}shares-heading">
		{name === undefined
			? "Where the year's gross pay goes"
			: `${name}: where the year's gross pay goes`}
	</svelte:element>
	<!-- A picture of the list under it, which says the same in words, so a screen reader skips
	     it. A part of 0% has no width, and is left out so that its dividing line is as well -->
	<div class="bar" aria-hidden="true">
		{#each shares as share (share.kind)}
			{#if share.shareBp > 0}
				<span class={share.kind} style:flex-grow={share.shareBp}></span>
			{/if}
		{/each}
	</div>
	<ul>
		{#each shares as share (share.kind)}
			<li>
				<span class={['swatch', share.kind]} aria-hidden="true"></span>
				<span class="name">{share.label}</span>
				<span class="amount">
					{formatPence(share.amountPence)} ({formatShareBp(share.shareBp)})
				</span>
			</li>
		{/each}
	</ul>
</section>

<style>
	/* Each part has a fill of its own, made of three colours, so that no part is told from
	   another by its colour alone: two solid fills, then four patterns of lines or dots */
	section {
		--fill: var(--accent);
		--line: var(--ink);
		--ground: var(--page);
	}

	.bar {
		display: flex;
		height: 2.5rem;
		border: var(--edge) solid var(--rule-strong);
	}

	.bar span + span {
		border-left: var(--edge) solid var(--ground);
	}

	.take-home {
		background: var(--fill);
	}

	.income-tax {
		background: var(--line);
	}

	.national-insurance {
		background: repeating-linear-gradient(135deg, var(--line) 0 2px, var(--ground) 2px 7px);
	}

	.pension {
		background: radial-gradient(var(--line) 1.5px, var(--ground) 2px) 0 0 / 6px 6px;
	}

	.student-loan {
		background: repeating-linear-gradient(0deg, var(--line) 0 2px, var(--ground) 2px 6px);
	}

	.postgraduate-loan {
		background: repeating-linear-gradient(90deg, var(--line) 0 2px, var(--ground) 2px 6px);
	}

	ul {
		list-style: none;
	}

	li {
		display: grid;
		grid-template-columns: 1.5rem minmax(0, 1fr);
		gap: 0 var(--space-3);
		align-items: center;
		padding-block: var(--space-2);
		border-bottom: 1px solid var(--rule);
	}

	.swatch {
		height: 1.5rem;
		border: var(--edge) solid var(--rule-strong);
	}

	.name {
		font-weight: 700;
	}

	.amount {
		grid-column: 2;
		font-variant-numeric: tabular-nums;
	}

	/* From 600px the amount sits at the end of the name's row, and the list ends where the prose
	   ends */
	@media (min-width: 600px) {
		ul {
			max-width: var(--measure);
		}

		li {
			grid-template-columns: 1.5rem minmax(0, 1fr) auto;
		}

		.amount {
			grid-column: auto;
			text-align: right;
		}
	}

	/* Forced colours drop a background colour and keep a gradient as written, so the fills are
	   drawn in the system's own colours and left alone */
	@media (forced-colors: active) {
		section {
			--fill: Highlight;
			--line: CanvasText;
			--ground: Canvas;
		}

		.bar span,
		.swatch {
			forced-color-adjust: none;
		}
	}
</style>
