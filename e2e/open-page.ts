import type { Page } from '@playwright/test';
import { ADSENSE_SCRIPT_URL } from '#lib/constants.ts';

/**
 * Opens a page and waits until it has hydrated, which the root layout marks with the `started`
 * class on the body. Under load the browser can show the page well before its script runs.
 * Google's advert script is answered with an empty one, on this page and every page reached
 * from it, so that the tests run without a network and never depend on Google or call it.
 * @param path - The address to open, such as `/hourly`
 */
export async function openPage(page: Page, path: string): Promise<void> {
	await page.route(
		(url) => url.href === ADSENSE_SCRIPT_URL,
		(route) => route.fulfill({ contentType: 'text/javascript', body: '' })
	);
	await page.goto(path);
	await page.locator('body.started').waitFor({ state: 'attached' });
}
