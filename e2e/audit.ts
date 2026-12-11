import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

// WCAG 2.2 at levels A and AA. axe tags each version's additions separately
const WCAG_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Fails the test if axe finds a WCAG violation on the page as it is now.
 * @param page - The page, in the state to audit
 */
export async function expectNoViolations(page: Page): Promise<void> {
	// The audit waits for any transition still running, such as the Calculate button's after a
	// click, so that axe reads the colours the page settles on
	await page.evaluate(async () => {
		await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
	});
	const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
	expect(results.violations).toEqual([]);
}
