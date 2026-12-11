<script lang="ts">
	import { page } from '$app/state';
	import { SITE_NAME } from '#lib/constants.ts';
</script>

<svelte:head>
	<title>Error: {SITE_NAME}</title>
	<!-- The stricter of this and the line in app.html applies, so no error page is indexed -->
	<meta name="robots" content="noindex" />
</svelte:head>

<!-- page.error.message is left out: SvelteKit fills it with its own text, such as "Not Found" -->
{#if page.status === 404}
	<h1>Page not found</h1>
	<p class="lead">There is no page at this address.</p>
{:else}
	<h1>Something went wrong</h1>
	<p class="lead">Reload the page to try again.</p>
{/if}
<p class="status">Error {page.status}</p>
<a class="button" href="/">Go home</a>

<style>
	.status {
		margin-block: var(--space-4) var(--space-6);
		color: var(--ink-quiet);
	}
</style>
