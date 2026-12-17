import { SITE_AUTHOR, SITE_NAME, SITE_URL } from './constants.ts';

const WEBSITE = { '@type': 'WebSite', name: SITE_NAME, url: `${SITE_URL}/` };

/**
 * Builds the home page's schema.org data, which names the site, as a script element.
 * @returns The element as HTML, safe to place unescaped
 */
export function websiteStructuredData(): string {
	return scriptElement({
		...WEBSITE,
		alternateName: new URL(SITE_URL).hostname,
		inLanguage: 'en-GB'
	});
}

/**
 * Builds a calculator page's schema.org data as a script element: a free finance application
 * that runs in the browser and is part of the site.
 * @param calculator - The page's heading, its meta description and its path, such as `/hourly`
 * @returns The element as HTML, safe to place unescaped
 */
export function calculatorStructuredData(calculator: {
	readonly name: string;
	readonly description: string;
	readonly path: string;
}): string {
	return scriptElement({
		'@type': 'WebApplication',
		name: calculator.name,
		description: calculator.description,
		url: `${SITE_URL}${calculator.path}`,
		applicationCategory: 'FinanceApplication',
		operatingSystem: 'Any',
		browserRequirements: 'Requires JavaScript',
		isAccessibleForFree: true,
		offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
		inLanguage: 'en-GB',
		isPartOf: WEBSITE
	});
}

/**
 * Builds a guide's schema.org data as a script element: an article by polyym, whom the About
 * page names, that the site publishes. It gives no dates: the page says in words when its rates were last checked, and no
 * other date is to hand.
 * @param article - The page's heading, its meta description and its path, such as
 *   `/guides/tax-codes`
 * @returns The element as HTML, safe to place unescaped
 */
export function articleStructuredData(article: {
	readonly headline: string;
	readonly description: string;
	readonly path: string;
}): string {
	const url = `${SITE_URL}${article.path}`;
	return scriptElement({
		'@type': 'Article',
		headline: article.headline,
		description: article.description,
		url,
		mainEntityOfPage: url,
		isAccessibleForFree: true,
		inLanguage: 'en-GB',
		author: { '@type': 'Person', name: SITE_AUTHOR, url: `${SITE_URL}/about` },
		publisher: { '@type': 'Organization', name: SITE_NAME, url: WEBSITE.url },
		isPartOf: WEBSITE
	});
}

function scriptElement(thing: Readonly<Record<string, unknown>>): string {
	// Every < is escaped, so that no value can end the element early
	const json = JSON.stringify({ '@context': 'https://schema.org', ...thing }).replaceAll(
		'<',
		String.raw`\u003c`
	);
	return `<script type="application/ld+json">${json}</script>`;
}
