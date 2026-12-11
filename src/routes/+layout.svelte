<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { SiteBar } from '#lib/components/index.ts';
	import { ADSENSE_PUBLISHER_ID, REPOSITORY_URL } from '#lib/constants.ts';
	import { watchTheme } from '#lib/stores/theme.svelte.ts';
	import '../app.css';

	let { children }: { children: Snippet } = $props();

	const SITE_PAGES = [
		{ href: '/about', label: 'About' },
		{ href: '/privacy', label: 'Privacy' }
	];

	onMount(watchTheme);

	// Tells the browser tests that the page has hydrated: a control used before then is reset, and
	// a form submitted before then reloads the page on the preview server, which sends none of
	// netlify.toml's headers. SvelteKit's own tests use the same class (packages/kit/test/setup.js
	// in github.com/sveltejs/kit)
	onMount(() => {
		document.body.classList.add('started');
	});
</script>

<!-- Google reads this line to confirm who owns the site. It is text only and loads nothing -->
<svelte:head>
	<meta name="google-adsense-account" content={ADSENSE_PUBLISHER_ID} />
</svelte:head>

<!-- The first thing Tab reaches. <main> takes the focus, so that Tab carries on from there -->
<a class="skip-link" href="#main">Skip to main content</a>

<SiteBar />

<main id="main" tabindex="-1">
	<div class="wrap page">
		<!-- Every figure is worked out by a script, so without scripts a form does nothing -->
		<noscript>
			<p class="no-script">
				The calculators need JavaScript. Turn it on in your browser to work out a figure.
			</p>
		</noscript>
		{@render children()}
	</div>
</main>

<footer class="site-foot">
	<div class="wrap">
		<p>by polyym</p>
		<nav aria-label="About this site">
			<ul>
				{#each SITE_PAGES as { href, label } (href)}
					<li>
						<a {href} aria-current={page.url.pathname === href ? 'page' : undefined}>{label}</a>
					</li>
				{/each}
				<li><a href={REPOSITORY_URL}>Source on GitHub</a></li>
			</ul>
		</nav>
	</div>
</footer>
