<script lang="ts">
	import { SITE_NAME, SITE_URL } from '#lib/constants.ts';

	let {
		title,
		description,
		path,
		structuredData
	}: {
		title: string;
		description: string;
		/** The page's path, such as `/hourly`, which the canonical address is built from */
		path: string;
		/** A script element from src/lib/structured-data.ts, for a page that has one */
		structuredData?: string;
	} = $props();

	// static/og.png, the picture shown when a link to any page is shared
	const IMAGE_URL = `${SITE_URL}/og.png`;
	const IMAGE_ALT = `${SITE_NAME}: take-home pay after income tax and National Insurance`;

	const url = $derived(`${SITE_URL}${path}`);
</script>

<svelte:head>
	<title>{title}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href={url} />
	<meta property="og:title" content={title} />
	<meta property="og:description" content={description} />
	<meta property="og:url" content={url} />
	<meta property="og:type" content="website" />
	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:locale" content="en_GB" />
	<meta property="og:image" content={IMAGE_URL} />
	<meta property="og:image:width" content="1200" />
	<meta property="og:image:height" content="630" />
	<meta property="og:image:alt" content={IMAGE_ALT} />
	<meta name="twitter:card" content="summary_large_image" />
	<meta name="twitter:title" content={title} />
	<meta name="twitter:description" content={description} />
	<meta name="twitter:image" content={IMAGE_URL} />
	{#if structuredData !== undefined}
		<!-- Safe as raw HTML: src/lib/structured-data.ts builds it and escapes every < in it -->
		{@html structuredData}
	{/if}
</svelte:head>
