import { expect, type Page } from '@playwright/test';

/** The width at which WCAG 2.2 success criterion 1.4.10 (Reflow) asks for no sideways scroll. */
export const REFLOW_WIDTH_PX = 320;

/** A common phone's width, for a check of the layout a phone gets. */
export const PHONE_WIDTH_PX = 390;

export const PHONE_HEIGHT_PX = 800;

/** The narrowest window in which a calculator's results sit beside its form. */
export const DESKTOP_WINDOW_PX = { width: 1280, height: 800 };

/**
 * Fails the test if the page scrolls sideways at its current size. It measures the page itself,
 * so a table that scrolls inside its own box passes: `expectTablesToFit` checks for that.
 */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
	const overflowPx = await page.evaluate(
		() => document.documentElement.scrollWidth - document.documentElement.clientWidth
	);
	expect(overflowPx).toBe(0);
}

/**
 * Fails the test if a table on show is wider than its place on the page at the page's current
 * size, so that it would scroll sideways in its box or run out of it. It fails with no table on
 * show as well, since it would then check nothing.
 */
export async function expectTablesToFit(page: Page): Promise<void> {
	const tables = page.getByRole('table');
	await expect(tables).not.toHaveCount(0);
	const overflowsPx = await tables.evaluateAll((shown) =>
		shown.map((table) => {
			// A table laid out as a list sits in a region with no box of its own, which would
			// measure as nothing. Its place is then the nearest box round the region
			let place = table.parentElement ?? table;
			while (getComputedStyle(place).display === 'contents' && place.parentElement !== null) {
				place = place.parentElement;
			}
			return place.scrollWidth - place.clientWidth;
		})
	);
	expect(overflowsPx.filter((overflowPx) => overflowPx !== 0)).toEqual([]);
}
