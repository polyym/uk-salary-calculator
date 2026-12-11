import type { Page } from '@playwright/test';

/**
 * Opens a page and waits until it has hydrated, which the root layout marks with the `started`
 * class on the body. Under load the browser can show the page well before its script runs.
 * @param path - The address to open, such as `/hourly`
 */
export async function openPage(page: Page, path: string): Promise<void> {
	await page.goto(path);
	await page.locator('body.started').waitFor({ state: 'attached' });
}
