import type { Locator } from '@playwright/test';

/**
 * Opens a section that starts closed: one of a form's optional sections, so that the fields
 * inside can be used, the full breakdown under a year's or a job's results, or the table of
 * common salaries. It presses the section's row, so a section that is already open closes.
 * @param area - The part of the page that holds the section, such as the form, one job's group
 *   or one year's results
 * @param name - The name on the section's row, such as `Pension`
 */
export async function toggleSection(area: Locator, name: string): Promise<void> {
	await area
		.locator('summary')
		.filter({ has: area.page().getByText(name, { exact: true }) })
		.click();
}
