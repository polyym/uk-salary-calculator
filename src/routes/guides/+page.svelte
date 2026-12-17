<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { SITE_NAME } from '#lib/constants.ts';
	import { GUIDES, GUIDES_PATH } from '#lib/guides/guides.ts';
</script>

<SEO
	title="Guides: {SITE_NAME}"
	description="Plain guides to tax codes, Scottish income tax and student loan repayments, with worked examples from the site's own calculators."
	path={GUIDES_PATH}
/>

<h1>Guides</h1>
<p class="lead">
	Each guide explains one part of a payslip. Its figures are worked out by the site's calculators,
	so a guide and a calculator always agree.
</p>

<ul class="page-links">
	{#each GUIDES as guide (guide.href)}
		<li>
			<h2><a href={guide.href}>{guide.title}</a></h2>
			<p>{guide.summary}</p>
		</li>
	{/each}
</ul>

<style>
	.page-links {
		margin-top: var(--space-6);
	}
</style>
