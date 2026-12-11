import type { Locator } from '@playwright/test';

/**
 * Opens one of a form's optional sections, which start closed, so that the fields inside can be
 * used. It presses the section's row, so a section that is already open closes.
 * @param form - The form, or the part of it that holds the section, such as one job's group
 * @param name - The name on the section's row, such as `Pension`
 */
export async function toggleSection(form: Locator, name: string): Promise<void> {
	await form
		.locator('summary')
		.filter({ has: form.page().getByText(name, { exact: true }) })
		.click();
}
