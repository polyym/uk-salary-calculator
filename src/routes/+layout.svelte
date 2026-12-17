<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { AdUnit, SiteBar } from '#lib/components/index.ts';
	import { onConsentApiReady, reopenConsentMessage } from '#lib/consent.ts';
	import { ADSENSE_PUBLISHER_ID, ADSENSE_SCRIPT_URL, REPOSITORY_URL } from '#lib/constants.ts';
	import { GUIDES_PATH } from '#lib/guides/guides.ts';
	import { watchTheme } from '#lib/stores/theme.svelte.ts';
	import { ADVERT_PATHS } from '#lib/tools.ts';
	import '../app.css';

	let { children }: { children: Snippet } = $props();

	const PRIVACY_PATH = '/privacy';

	const SITE_PAGES = [
		{ href: GUIDES_PATH, label: 'Guides' },
		{ href: '/about', label: 'About' },
		{ href: '/contact', label: 'Contact' },
		{ href: PRIVACY_PATH, label: 'Privacy' },
		{ href: '/terms', label: 'Terms' }
	];

	// One rule for everything of Google's. A page has an advert, Google's script and the button
	// that opens Google's consent message again, or it has none of them. An error shown at one
	// of these addresses is an error page, which Google's rules keep adverts off
	const hasAdvert = $derived(page.error === null && ADVERT_PATHS.includes(page.url.pathname));

	// Google's rules keep its script off the page its consent message links to, and the Privacy
	// page says that it loads nothing from Google. A move between pages inside the app keeps
	// every script that an earlier page loaded. So each link to the Privacy page, and each link
	// on it, loads a new document
	const isPrivacyPage = $derived(page.url.pathname === PRIVACY_PATH);

	let isConsentApiReady = $state(false);

	onMount(watchTheme);

	onMount(() => {
		onConsentApiReady(() => {
			isConsentApiReady = true;
		});
	});

	// Tells the browser tests that the page has hydrated: a control used before then is reset, and
	// a form submitted before then reloads the page on the preview server, which sends none of
	// netlify.toml's headers. SvelteKit's own tests use the same class (packages/kit/test/setup.js
	// in github.com/sveltejs/kit)
	onMount(() => {
		document.body.classList.add('started');
	});
</script>

<svelte:head>
	<!-- Google reads this line to confirm who owns the site. It is text only and loads nothing -->
	<meta name="google-adsense-account" content={ADSENSE_PUBLISHER_ID} />
	<!-- Google's tag as Google gives it. It is here and not in app.html, which every page shares -->
	{#if hasAdvert}
		<script async src={ADSENSE_SCRIPT_URL} crossorigin="anonymous"></script>
	{/if}
</svelte:head>

<div class="frame" data-sveltekit-reload={isPrivacyPage ? '' : undefined}>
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
			<!-- At the end of the content, far from Calculate and Download as CSV: Google's rules
			     keep adverts away from buttons. Each page gets a unit of its own, since Google
			     fills a unit once -->
			{#if hasAdvert}
				{#key page.url.pathname}
					<AdUnit />
				{/key}
			{/if}
		</div>
	</main>

	<footer class="site-foot">
		<div class="wrap">
			<p>by polyym</p>
			<nav aria-label="About this site">
				<ul>
					{#each SITE_PAGES as { href, label } (href)}
						<li>
							<a
								{href}
								aria-current={page.url.pathname === href ? 'page' : undefined}
								data-sveltekit-reload={href === PRIVACY_PATH ? '' : undefined}
							>
								{label}
							</a>
						</li>
					{/each}
					<!-- Shown once Google's consent API is ready, so that it is never a button that
					     does nothing: a browser that blocks Google's script gets none -->
					{#if hasAdvert && isConsentApiReady}
						<li><button type="button" onclick={reopenConsentMessage}>Cookie settings</button></li>
					{/if}
					<li><a href={REPOSITORY_URL}>Source on GitHub</a></li>
				</ul>
			</nav>
		</div>
	</footer>
</div>
