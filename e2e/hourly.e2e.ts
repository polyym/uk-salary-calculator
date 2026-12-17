import { expect, test } from '@playwright/test';
import { AMOUNT_MISSING_MESSAGE } from '#lib/errors.ts';
import { must } from '#lib/testing.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import { expectNoSidewaysScroll, PHONE_HEIGHT_PX, REFLOW_WIDTH_PX } from './reflow.ts';

// The main flow, then an audit of each state that shows something new. The unit tests in src/lib
// check the figures, and the rules of each module that has a test file beside it

test('should show the working and the results table for an hourly rate', async ({ page }) => {
	// From the home page through the nav, which moves to the calculator and marks it as shown
	await openPage(page, '/');
	const nav = page.getByRole('navigation', { name: 'Calculators' });
	const hourlyTab = nav.getByRole('link', { name: 'Hourly', exact: true });
	await hourlyTab.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Hourly wage calculator');
	await expect(hourlyTab).toHaveAttribute('aria-current', 'page');
	await expect(nav.locator('[aria-current]')).toHaveCount(1);

	await page.getByLabel('Hourly rate').fill('12.71');
	await expect(page.getByLabel('Hours a week')).toHaveValue('37.5');
	await page.getByRole('button', { name: 'Calculate' }).click();
	// A pattern meets the text with the markup's line breaks and indents still in it
	await expect(page.getByText(/an hour × 37\.5\s+hours = £[\d,.]+ a week/)).toBeVisible();
	const table = page.getByRole('table', { name: 'Pay and deductions by period' });
	await expect(table).toBeVisible();
	await expect(page.getByRole('status')).toHaveText(
		/£[\d,.]+ a year\. Take-home pay is\s+£[\d,.]+ on a payslip and\s+£[\d,.]+ for the year\./
	);
	// The working comes after the take-home pay and its table, which a phone then shows first.
	// The caption stands for the table, which is a list with no box of its own on a phone
	const working = page.getByRole('heading', { name: 'Weekly and yearly pay' });
	expect(must(await working.boundingBox()).y).toBeGreaterThan(
		must(await table.locator('caption').boundingBox()).y
	);

	// The results are wider than the empty form, so check the narrowest phone width as well
	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);

	// The result is a new state with new content, so audit it as well
	await expectNoViolations(page);
});

test('should mark a blank hourly rate and move focus to it', async ({ page }) => {
	await openPage(page, '/hourly');
	await page.getByRole('button', { name: 'Calculate' }).click();
	const hourlyRate = page.getByLabel('Hourly rate');
	await expect(hourlyRate).toBeFocused();
	await expect(hourlyRate).toHaveAttribute('aria-invalid', 'true');
	await expect(hourlyRate).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(AMOUNT_MISSING_MESSAGE))
	);
	// A description is read even from a hidden element, so check that the message shows too
	await expect(page.getByText(AMOUNT_MISSING_MESSAGE)).toBeVisible();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toHaveCount(0);

	await expectNoViolations(page);
});

test('should work out an hourly rate on the Scottish rates', async ({ page }) => {
	await openPage(page, '/hourly');
	await page.getByLabel('Hourly rate').fill('18');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await page
		.getByRole('group', { name: 'Where you pay income tax' })
		.getByRole('radio', { name: 'Scotland' })
		.check();
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £18.00 for 37.5 hours on monthly pay in 2026 to 2027, as the unit test of the hourly
	// calculator works it by hand: £35,100.00 a year on S1257L takes home £28,778.11
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is\s+£2,398\.11 on a payslip and\s+£28,778\.11 for the year\./
	);
	const headline = page.getByRole('region', { name: 'Your take-home pay' });
	await expect(headline).toContainText('Payslips use tax code S1257L, worked out by the page.');
	await expect(headline).toContainText('Income tax is at the rates for Scotland.');
});
