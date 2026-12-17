import { expect, test } from '@playwright/test';
import {
	ADSENSE_PUBLISHER_ID,
	ADSENSE_SCRIPT_URL,
	PRIVACY_UPDATED_DATE,
	SITE_URL,
	TERMS_UPDATED_DATE
} from '#lib/constants.ts';
import { must } from '#lib/testing.ts';
import { ADVERT_PATHS } from '#lib/tools.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import { expectNoSidewaysScroll, PHONE_HEIGHT_PX, REFLOW_WIDTH_PX } from './reflow.ts';

const COLOR_SCHEMES: readonly ('light' | 'dark')[] = ['light', 'dark'];

// The bar on a phone is two rows of 44px, the room over them for a focus ring, and its edge: 98px
// at the browser's usual text size. A third row would add 44px
const PHONE_BAR_MAX_HEIGHT_PX = 100;

// How far the focus ring reaches from a control: its 3px offset and its 4px width
const FOCUS_RING_REACH_PX = 7;

// Where a PNG file gives its width and its height in pixels, each as a four-byte number
const PNG_WIDTH_OFFSET = 16;
const PNG_HEIGHT_OFFSET = 20;

// Each icon file with the type it is served as. The browser's PNG is the size its link states,
// and Apple's is the 180px that an iPhone's home screen draws. Nothing links to /favicon.ico: a
// browser asks for it by that name beside a file that is not a page
const ICONS: readonly { path: string; type: RegExp; size?: string }[] = [
	{ path: '/favicon.png', type: /^image\/png$/, size: '192x192' },
	{ path: '/favicon.svg', type: /^image\/svg\+xml$/ },
	{ path: '/apple-touch-icon.png', type: /^image\/png$/, size: '180x180' },
	{ path: '/favicon.ico', type: /^image\/(?:x-icon|vnd\.microsoft\.icon)$/ }
];

// Each page, with the link that marks the page as the current one and the nav it is in: a
// calculator's own link, and the footer's link to a page of prose. The home page's is the site
// name, which is in the bar and in no nav. A guide has no link of its own in the bar or the footer
const PAGES: readonly {
	path: string;
	nav?: 'Calculators' | 'About this site';
	link?: string;
	title: string;
	kind: 'calculator' | 'guide' | 'prose';
}[] = [
	{
		path: '/',
		link: 'UK salary calculator',
		title: 'UK salary calculator 2026/27: take-home pay after tax',
		kind: 'prose'
	},
	{
		path: '/take-home',
		nav: 'Calculators',
		link: 'Take-home',
		title: 'Take-home pay calculator UK 2026/27: salary after tax',
		kind: 'calculator'
	},
	{
		path: '/hourly',
		nav: 'Calculators',
		link: 'Hourly',
		title: 'Hourly wage calculator UK 2026/27: pay after tax',
		kind: 'calculator'
	},
	{
		path: '/required-salary',
		nav: 'Calculators',
		link: 'Target',
		title: 'Required salary calculator UK 2026/27: net to gross',
		kind: 'calculator'
	},
	{
		path: '/two-jobs',
		nav: 'Calculators',
		link: 'Two jobs',
		title: 'Two jobs tax calculator UK 2026/27: second job tax',
		kind: 'calculator'
	},
	{
		path: '/year-comparison',
		nav: 'Calculators',
		link: 'Years',
		title: 'Compare tax years: UK take-home pay 2024/25 to 2026/27',
		kind: 'calculator'
	},
	{
		path: '/guides',
		nav: 'About this site',
		link: 'Guides',
		title: 'Guides: UK salary calculator',
		kind: 'prose'
	},
	{
		path: '/guides/tax-codes',
		title: 'What your tax code means: 1257L, BR, 0T and emergency codes',
		kind: 'guide'
	},
	{
		path: '/guides/scottish-income-tax',
		title: 'Scottish income tax 2026/27: rates, bands and take-home pay',
		kind: 'guide'
	},
	{
		path: '/guides/student-loan-repayments',
		title: 'Student loan repayments 2026/27: thresholds for every plan',
		kind: 'guide'
	},
	{
		path: '/about',
		nav: 'About this site',
		link: 'About',
		title: 'About: UK salary calculator',
		kind: 'prose'
	},
	{
		path: '/contact',
		nav: 'About this site',
		link: 'Contact',
		title: 'Contact: UK salary calculator',
		kind: 'prose'
	},
	{
		path: '/privacy',
		nav: 'About this site',
		link: 'Privacy',
		title: 'Privacy: UK salary calculator',
		kind: 'prose'
	},
	{
		path: '/terms',
		nav: 'About this site',
		link: 'Terms',
		title: 'Terms: UK salary calculator',
		kind: 'prose'
	}
];

for (const { path, nav, link, title, kind } of PAGES) {
	test(`${path} loads with its title and nav link, a working skip link, no error and no sideways scroll`, async ({
		page,
		baseURL
	}) => {
		// The Privacy page says which pages load a script from Google, and that the site loads
		// nothing else from another address
		const requestsElsewhere: string[] = [];
		page.on('request', (request) => {
			if (new URL(request.url()).origin !== baseURL) {
				requestsElsewhere.push(request.url());
			}
		});
		const errors: string[] = [];
		page.on('pageerror', (error) => {
			errors.push(error.message);
		});
		page.on('console', (message) => {
			if (message.type() === 'error') {
				errors.push(message.text());
			}
		});

		await openPage(page, path);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		await expect(page).toHaveTitle(title);
		// A search engine is told the one address the page has, and may index it
		await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
			'href',
			`${SITE_URL}${path}`
		);
		await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'index, follow');
		// The line Google reads to confirm who owns the site. The locator fails on a second one
		await expect(page.locator('meta[name="google-adsense-account"]')).toHaveAttribute(
			'content',
			ADSENSE_PUBLISHER_ID
		);

		// Its own link, and no other on the page, is marked as the current page
		if (link !== undefined) {
			const landmark =
				nav === undefined ? page.getByRole('banner') : page.getByRole('navigation', { name: nav });
			await expect(landmark.getByRole('link', { name: link, exact: true })).toHaveAttribute(
				'aria-current',
				'page'
			);
		}
		await expect(page.locator('[aria-current]')).toHaveCount(link === undefined ? 0 : 1);

		// A calculator's summary has its live region on the page, empty, before any result: a
		// screen reader may miss one that arrives holding its text. The other pages have no summary
		if (kind === 'calculator') {
			await expect(page.getByRole('status')).toHaveText('');
			// One sentence under the heading says what the calculator works out, before any press
			await expect(page.locator('h1 + .lead')).toBeVisible();
		} else {
			await expect(page.getByRole('status')).toHaveCount(0);
		}
		// What a calculator or a guide is, for a search engine, comes with the page and not after
		// a result
		if (kind !== 'prose') {
			await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
		}

		await expectNoSidewaysScroll(page);

		// A keyboard user can skip the nav from the first Tab stop. The link is the same on every
		// page, but the <main> it lands on is each page's own
		await page.keyboard.press('Tab');
		const skipLink = page.getByRole('link', { name: 'Skip to main content' });
		await expect(skipLink).toBeFocused();
		await expect(skipLink).toBeInViewport();
		await page.keyboard.press('Enter');
		await expect(page.getByRole('main')).toBeFocused();

		// The narrowest phone width as well, where the nav has least room
		await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
		await expectNoSidewaysScroll(page);
		// The bar keeps to two rows there, once the font that sets the widths has loaded: the
		// site name and the theme switch, then the five links
		await page.evaluate(() => document.fonts.ready);
		const bar = must(await page.getByRole('banner').boundingBox());
		expect(bar.height).toBeLessThanOrEqual(PHONE_BAR_MAX_HEIGHT_PX);
		// The site name keeps to one line, which its row's height does not show: two lines fit in
		// it. Its focus ring has room under the bar's top edge, which is the window's
		const siteName = page.getByRole('banner').getByRole('link', { name: 'UK salary calculator' });
		const siteNameLines = await siteName.evaluate((link) => {
			const text = document.createRange();
			text.selectNodeContents(link);
			return text.getClientRects().length;
		});
		expect(siteNameLines).toBe(1);
		expect(must(await siteName.boundingBox()).y - bar.y).toBeGreaterThanOrEqual(
			FOCUS_RING_REACH_PX
		);
		expect(errors).toEqual([]);
		expect(requestsElsewhere).toEqual(ADVERT_PATHS.includes(path) ? [ADSENSE_SCRIPT_URL] : []);
	});

	// Each theme has its own colours, so each is audited. The page follows the device's setting
	// until the visitor chooses a theme
	for (const colorScheme of COLOR_SCHEMES) {
		test(`${path} passes the accessibility audit in the ${colorScheme} theme`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await openPage(page, path);
			await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
			await expectNoViolations(page);
		});
	}

	if (kind === 'calculator') {
		test(`${path} loads with the general points closed, and still in the page`, async ({
			page
		}) => {
			await openPage(page, path);
			const help = page.getByRole('region', { name: 'How the figures are worked out' });
			// What the figures cover shows without a press
			await expect(
				help.getByText(
					'Estimates for employees on National Insurance category letter A, not company directors. Not tax advice.'
				)
			).toBeVisible();
			const topic = help
				.locator('details')
				.filter({ has: page.getByRole('heading', { name: 'General points' }) });
			await expect(topic).not.toHaveAttribute('open');
			// The points are in the page while the topic is closed, and show once it is open: who the
			// figures are for, the rule on a main home, which the form leaves to the help, and the
			// letters HMRC sends, which the results leave to it
			const points = [
				'They are not for company directors.',
				'If you have more than one home, choose where your main home is.',
				'through a tax calculation letter (P800)'
			].map((words) => topic.locator('li').filter({ hasText: words }));
			for (const point of points) {
				await expect(point).toBeAttached();
				await expect(point).toBeHidden();
			}
			await topic.locator('summary').click();
			for (const point of points) {
				await expect(point).toBeVisible();
			}
		});
	}
}

test('should keep a chosen theme across a reload, and follow the device on System', async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await openPage(page, '/');
	const html = page.locator('html');
	const themeSwitch = page.getByLabel('Theme');
	await expect(themeSwitch).toHaveValue('system');
	await expect(html).toHaveAttribute('data-theme', 'light');

	await themeSwitch.selectOption('Dark');
	await expect(html).toHaveAttribute('data-theme', 'dark');
	// The browser's own bar takes the dark page's colour too, though the device asks for light
	const pageColour = await html.evaluate((root) =>
		getComputedStyle(root).getPropertyValue('--page')
	);
	for (const colorScheme of COLOR_SCHEMES) {
		await expect(page.locator(`meta[name="theme-color"][media*="${colorScheme}"]`)).toHaveAttribute(
			'content',
			pageColour
		);
	}
	// The page is dark as soon as it loads, before the app has started, and the switch shows
	// the choice once it has
	await page.reload();
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await page.locator('body.started').waitFor({ state: 'attached' });
	await expect(themeSwitch).toHaveValue('dark');
	await expect(html).toHaveAttribute('data-theme', 'dark');

	await themeSwitch.selectOption('System');
	await expect(html).toHaveAttribute('data-theme', 'light');
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(html).toHaveAttribute('data-theme', 'dark');
	await page.emulateMedia({ colorScheme: 'light' });
	await expect(html).toHaveAttribute('data-theme', 'light');

	// A light choice holds on a dark device
	await themeSwitch.selectOption('Light');
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(html).toHaveAttribute('data-theme', 'light');
});

test('/sitemap.xml lists each page once, by its canonical address', async ({ request }) => {
	const response = await request.get('/sitemap.xml');
	const sitemap = await response.text();
	const addresses = Array.from(
		sitemap.matchAll(/<loc>(?<address>.*?)<\/loc>/g),
		(match) => match.groups?.address
	);
	expect(addresses).toEqual(PAGES.map(({ path }) => `${SITE_URL}${path}`));
});

// A search result shows a page's description under its title, so two pages with one description
// would read as the same page there
test('every page is served with a description of its own', async ({ request }) => {
	const descriptions = new Set<string>();
	for (const { path } of PAGES) {
		const response = await request.get(path);
		const html = await response.text();
		descriptions.add(
			must(/<meta name="description" content="(?<text>[^"]+)"/.exec(html)?.groups?.text)
		);
	}
	expect(descriptions.size).toBe(PAGES.length);
});

// A page that can change says when it last did. Each date is a constant that is changed with the
// page's meaning
for (const { path, heading, updatedDate } of [
	{ path: '/privacy', heading: 'Privacy', updatedDate: PRIVACY_UPDATED_DATE },
	{ path: '/terms', heading: 'Terms', updatedDate: TERMS_UPDATED_DATE }
]) {
	test(`${path} has its heading, the date it last changed and no structured data`, async ({
		page
	}) => {
		await openPage(page, path);
		const main = page.getByRole('main');
		await expect(main.getByRole('heading', { level: 1, name: heading, exact: true })).toBeVisible();
		await expect(main.getByText(`Last updated: ${updatedDate}.`)).toBeVisible();
		// Structured data tells a search engine what a calculator or a guide is. These pages are
		// neither
		await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(0);
	});
}

test("/privacy has a section on email, with a link to GitHub's privacy statement", async ({
	page
}) => {
	await openPage(page, '/privacy');
	const main = page.getByRole('main');
	await expect(main.getByRole('heading', { level: 2, name: 'If you email' })).toBeVisible();
	await expect(main.getByRole('link', { name: "GitHub's privacy statement" })).toHaveAttribute(
		'href',
		'https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement'
	);
});

test('a page links to the icons, and each is served in its type and size', async ({
	page,
	request
}) => {
	// A guide, as its address is a folder deep and the links are relative
	await openPage(page, '/guides/tax-codes');
	const links = await page
		.locator('link[rel="icon"], link[rel="apple-touch-icon"]')
		.evaluateAll((found: HTMLLinkElement[]) =>
			found.map((link) => ({ path: new URL(link.href).pathname, sizes: link.sizes.value }))
		);
	expect(links).toEqual([
		{ path: '/favicon.png', sizes: '192x192' },
		{ path: '/favicon.svg', sizes: '' },
		{ path: '/apple-touch-icon.png', sizes: '' }
	]);

	for (const { path, type, size } of ICONS) {
		const response = await request.get(path);
		expect(response.status(), path).toBe(200);
		expect(response.headers()['content-type'], path).toMatch(type);
		if (size === undefined) {
			continue;
		}
		const file = await response.body();
		const width = file.readUInt32BE(PNG_WIDTH_OFFSET);
		const height = file.readUInt32BE(PNG_HEIGHT_OFFSET);
		expect(`${String(width)}x${String(height)}`, path).toBe(size);
	}
});

// Google reads a page as the server sends it, before any script runs. The pattern matches each
// whole meta tag of that name
test('every page is served with the AdSense account in it once', async ({ request }) => {
	for (const { path } of PAGES) {
		const response = await request.get(path);
		const html = await response.text();
		expect(html.match(/<meta name="google-adsense-account"[^>]*>/g)).toEqual([
			`<meta name="google-adsense-account" content="${ADSENSE_PUBLISHER_ID}"/>`
		]);
	}
});

test('/ads.txt is one line of plain text that names the AdSense account', async ({ request }) => {
	const response = await request.get('/ads.txt');
	expect(response.status()).toBe(200);
	expect(response.headers()['content-type']).toMatch(/^text\/plain\b/);
	expect(await response.text()).toBe(
		`google.com, ${ADSENSE_PUBLISHER_ID.replace('ca-', '')}, DIRECT, f08c47fec0942fa0\n`
	);
});

// The error page marks no nav link and has no summary, so it is checked for its heading, its
// title and sideways scroll. A missing page logs the 404 to the console, so console errors are
// not checked. Google's rules keep adverts off an error page, so it asks nothing of Google
test('/no-such-page shows the error page with no sideways scroll', async ({ page, baseURL }) => {
	const requestsElsewhere: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).origin !== baseURL) {
			requestsElsewhere.push(request.url());
		}
	});
	await openPage(page, '/no-such-page');
	await expect(page.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible();
	await expect(page).toHaveTitle('Error: UK salary calculator');
	// The app's own line allows indexing, and the error page's stricter line overrules it
	await expect(page.locator('meta[name="robots"][content="noindex"]')).toHaveCount(1);
	await expectNoSidewaysScroll(page);
	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
	expect(requestsElsewhere).toEqual([]);
});

for (const colorScheme of COLOR_SCHEMES) {
	test(`/no-such-page passes the accessibility audit in the ${colorScheme} theme`, async ({
		page
	}) => {
		await page.emulateMedia({ colorScheme });
		await openPage(page, '/no-such-page');
		await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
		await expectNoViolations(page);
	});
}
