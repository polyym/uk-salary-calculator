import { expect, test, type Page } from '@playwright/test';
import { ADSENSE_PUBLISHER_ID, ADSENSE_SCRIPT_URL, ADVERT_SLOT_ID } from '#lib/constants.ts';
import { GUIDES, GUIDES_PATH } from '#lib/guides/guides.ts';
import { must } from '#lib/testing.ts';
import { ADVERT_PATHS } from '#lib/tools.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import {
	DESKTOP_WINDOW_PX,
	expectNoSidewaysScroll,
	PHONE_HEIGHT_PX,
	REFLOW_WIDTH_PX
} from './reflow.ts';

// The pages with no advert, an address with no page among them
const PLAIN_PATHS = [
	GUIDES_PATH,
	...GUIDES.map(({ href }) => href),
	'/about',
	'/contact',
	'/privacy',
	'/terms',
	'/no-such-page'
];

const TOUCH_TARGET_PX = 44;

// Google's tag as its script's address appears in a page the server sends
const SCRIPT_TAG_PATTERN = /<script[^>]*adsbygoogle\.js[^>]*><\/script>/g;

// These tests meet an empty script in place of Google's (see openPage), so they check what the
// site asks of Google and never what Google does: an advert, the consent message and its cookies
// show only on the live site

/**
 * Stands in for Google's script at the moment its consent API is ready. It gives the API its
 * function, which here only marks the page, turns the queue into one that runs an entry as soon
 * as it is pushed, as Google's does from then on, and runs what the page had queued.
 */
async function makeConsentApiReady(page: Page): Promise<void> {
	await page.evaluate(() => {
		const consentApi = window.googlefc;
		if (consentApi?.callbackQueue === undefined) {
			throw new Error('The page has made no queue for the consent API');
		}
		const queued = consentApi.callbackQueue;
		const runningQueue: typeof queued = [];
		runningQueue.push = (...entries) => {
			for (const entry of entries) {
				entry.CONSENT_API_READY();
			}
			return 0;
		};
		consentApi.callbackQueue = runningQueue;
		consentApi.showRevocationMessage = () => {
			document.body.dataset.consentMessage = 'opened';
		};
		for (const entry of queued) {
			entry.CONSENT_API_READY();
		}
	});
}

/** Reads what makes a footer control look as it does, in the page. */
function readLook(control: Element): Record<string, string> {
	const { color, fontSize, fontFamily, textDecorationLine } = getComputedStyle(control);
	return { color, fontSize, fontFamily, textDecorationLine };
}

for (const path of ADVERT_PATHS) {
	test(`${path} ends with one advert, in a box that keeps room for it`, async ({ page }) => {
		await openPage(page, path);
		const unit = page.getByRole('main').locator('ins.adsbygoogle');
		await expect(unit).toHaveCount(1);
		await expect(unit).toHaveAttribute('data-ad-client', ADSENSE_PUBLISHER_ID);
		await expect(unit).toHaveAttribute('data-ad-slot', ADVERT_SLOT_ID);
		// The page has asked Google's script, once, to fill the unit
		expect(await page.evaluate(() => window.adsbygoogle)).toEqual([{}]);

		// With no advert in it the box is as tall as the room it keeps, and the last thing in
		// <main>, so an advert that arrives moves only the footer
		const box = unit.locator('..');
		const reservedHeight = await page.evaluate(() =>
			getComputedStyle(document.documentElement).getPropertyValue('--advert-height')
		);
		const { height } = must(await box.boundingBox());
		expect(`${String(height)}px`).toBe(reservedHeight);
		expect(
			await box.evaluate(
				(advert) => advert === document.querySelector('main')?.lastElementChild?.lastElementChild
			)
		).toBe(true);

		// Google's script marks a unit it has no advert for. Google's rule then hides the unit,
		// and the box keeps its room
		await unit.evaluate((ins: HTMLElement) => {
			ins.dataset.adStatus = 'unfilled';
		});
		await expect(unit).toHaveCSS('display', 'none');
		expect(must(await box.boundingBox()).height).toBe(height);
	});
}

// Google's rules keep an advert away from a button. Two jobs has the tallest form, which ends
// with Calculate, and beside the results it reaches further down the page than they do. On the
// take-home page only the closed common salaries row lies between the form and the advert
for (const path of ['/two-jobs', '/take-home']) {
	test(`the advert on ${path} keeps to the results column where the form is the taller one`, async ({
		page
	}) => {
		await page.setViewportSize(DESKTOP_WINDOW_PX);
		await openPage(page, path);
		const calculate = must(await page.getByRole('button', { name: 'Calculate' }).boundingBox());
		const advert = must(await page.locator('ins.adsbygoogle').boundingBox());
		// Only the advert's place across the page keeps it from under the button
		expect(advert.y).toBeGreaterThan(calculate.y + calculate.height);
		expect(advert.x).toBeGreaterThan(calculate.x + calculate.width);
	});
}

// Google reads a page as the server sends it. Its rules keep its script off the page its
// consent message links to, and adverts off an error page
test('the server sends the advert script in each page with an advert, and in no other', async ({
	request
}) => {
	for (const path of ADVERT_PATHS) {
		const response = await request.get(path);
		const html = await response.text();
		expect(html.match(SCRIPT_TAG_PATTERN)).toEqual([
			`<script async="" src="${ADSENSE_SCRIPT_URL}" crossorigin="anonymous"></script>`
		]);
	}
	for (const path of PLAIN_PATHS) {
		const response = await request.get(path);
		expect(await response.text()).not.toContain('adsbygoogle');
	}
});

for (const path of PLAIN_PATHS) {
	test(`${path} has no advert and no Cookie settings button`, async ({ page }) => {
		await openPage(page, path);
		await makeConsentApiReady(page);
		await expect(page.locator('ins.adsbygoogle')).toHaveCount(0);
		expect(await page.evaluate(() => window.adsbygoogle)).toBeUndefined();
		await expect(page.getByRole('button', { name: 'Cookie settings' })).toHaveCount(0);
	});
}

test('a move from a page without adverts to a calculator loads the script, and each calculator gets a unit of its own', async ({
	page
}) => {
	const scriptRequests: string[] = [];
	page.on('request', (request) => {
		if (request.url() === ADSENSE_SCRIPT_URL) {
			scriptRequests.push(request.url());
		}
	});
	await openPage(page, '/about');
	expect(scriptRequests).toHaveLength(0);

	const calculators = page.getByRole('navigation', { name: 'Calculators' });
	await calculators.getByRole('link', { name: 'Hourly' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Hourly wage calculator' })
	).toBeVisible();
	await expect(page.locator('ins.adsbygoogle')).toHaveCount(1);
	await expect.poll(() => scriptRequests).toHaveLength(1);

	await calculators.getByRole('link', { name: 'Two jobs' }).click();
	await expect(
		page.getByRole('heading', { level: 1, name: 'Two jobs tax calculator' })
	).toBeVisible();
	await expect(page.locator('ins.adsbygoogle')).toHaveCount(1);
	// The same document throughout, so its queue holds a request for each calculator's unit
	expect(await page.evaluate(() => window.adsbygoogle)).toEqual([{}, {}]);
	// A move between two pages with adverts keeps the script it has
	expect(scriptRequests).toHaveLength(1);
});

// Google's rules keep adverts off an error page. A page whose code cannot be fetched, as when
// the network drops, shows the error page at the address of the page asked for
test("an error shown at a calculator's address has no advert, script or Cookie settings button", async ({
	page
}) => {
	await openPage(page, '/about');
	await page.route('**/_app/immutable/nodes/**', (route) => route.abort());
	await page
		.getByRole('navigation', { name: 'Calculators' })
		.getByRole('link', { name: 'Hourly' })
		.click();
	await expect(page.getByRole('heading', { level: 1, name: 'Something went wrong' })).toBeVisible();
	await expect(page).toHaveURL('/hourly');
	await makeConsentApiReady(page);
	await expect(page.locator('ins.adsbygoogle')).toHaveCount(0);
	await expect(page.locator(`script[src="${ADSENSE_SCRIPT_URL}"]`)).toHaveCount(0);
	expect(await page.evaluate(() => window.adsbygoogle)).toBeUndefined();
	await expect(page.getByRole('button', { name: 'Cookie settings' })).toHaveCount(0);
});

test("a unit that Google's script cannot place leaves the page working", async ({ page }) => {
	// Google's script throws from the page's request for an advert it cannot place
	await page.addInitScript(() => {
		window.adsbygoogle = [];
		window.adsbygoogle.push = () => {
			throw new Error('No slot size');
		};
	});
	const errors: string[] = [];
	page.on('pageerror', (error) => {
		errors.push(error.message);
	});
	// openPage waits for the page to start, which an error thrown on would stop
	await openPage(page, '/hourly');
	expect(errors).toEqual(['No slot size']);
});

// The Privacy page says that it loads nothing from Google. A document that had moved to it
// from a page with adverts would still hold Google's script
test('every way to the Privacy page and away from it loads a new document', async ({ page }) => {
	const isFreeOfAdvertRequests = () => page.evaluate(() => window.adsbygoogle === undefined);
	const privacyHeading = page.getByRole('heading', { level: 1, name: 'Privacy' });
	// A link pressed before its page has hydrated loads a new document in any case, so each
	// press waits until the app could have handled it
	const hydrated = page.locator('body.started');

	await openPage(page, '/');
	expect(await isFreeOfAdvertRequests()).toBe(false);
	await page
		.getByRole('navigation', { name: 'About this site' })
		.getByRole('link', { name: 'Privacy' })
		.click();
	await expect(privacyHeading).toBeVisible();
	expect(await isFreeOfAdvertRequests()).toBe(true);
	await hydrated.waitFor({ state: 'attached' });

	// Away to a calculator, which asks for its advert in a document of its own
	await page
		.getByRole('navigation', { name: 'Calculators' })
		.getByRole('link', { name: 'Take-home' })
		.click();
	await expect.poll(() => page.evaluate(() => window.adsbygoogle)).toEqual([{}]);
	// Back, to the Privacy page as it was
	await page.goBack();
	await expect(privacyHeading).toBeVisible();
	expect(await isFreeOfAdvertRequests()).toBe(true);

	// The home page's own link to the Privacy page
	await page.getByRole('banner').getByRole('link', { name: 'UK salary calculator' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('UK take-home pay calculators');
	await hydrated.waitFor({ state: 'attached' });
	await page.getByRole('main').getByRole('link', { name: 'Privacy page' }).click();
	await expect(privacyHeading).toBeVisible();
	expect(await isFreeOfAdvertRequests()).toBe(true);
});

test("Cookie settings appears once Google's consent API is ready, looks like the footer's links and opens the message again", async ({
	page
}) => {
	await page.emulateMedia({ colorScheme: 'light' });
	await openPage(page, '/');
	const footerNav = page.getByRole('navigation', { name: 'About this site' });
	const button = footerNav.getByRole('button', { name: 'Cookie settings' });
	// A browser that blocks Google's script never has the API, and gets no button
	await expect(button).toHaveCount(0);

	await makeConsentApiReady(page);
	await expect(button).toBeVisible();
	const link = footerNav.getByRole('link', { name: 'Source on GitHub' });
	expect(await button.evaluate(readLook)).toEqual(await link.evaluate(readLook));
	expect(must(await button.boundingBox()).height).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);

	// The footer with the button in it is a new state, so audit it, in each theme
	await expectNoViolations(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expectNoViolations(page);

	const body = page.locator('body');
	await expect(body).not.toHaveAttribute('data-consent-message');
	await button.click();
	await expect(body).toHaveAttribute('data-consent-message', 'opened');

	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
});
