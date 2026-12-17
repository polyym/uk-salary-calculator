import { expect, test } from '@playwright/test';
import { AMOUNT_MISSING_MESSAGE, noSuchDCodeMessage } from '#lib/errors.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import {
	expectNoSidewaysScroll,
	expectTablesToFit,
	PHONE_HEIGHT_PX,
	PHONE_WIDTH_PX,
	REFLOW_WIDTH_PX
} from './reflow.ts';
import { toggleSection } from './sections.ts';

// The main flow, then an audit of each state that shows something new. The unit tests in src/lib
// check the figures, and the rules of each module that has a test file beside it

const SMALL_PHONE_WIDTH_PX = 375;

test('should show the change table for a salary, the earlier year first', async ({ page }) => {
	await openPage(page, '/year-comparison');
	await page.getByLabel('Yearly salary').fill('35000');
	// Picking the second field's year in the first moves the second to another year, and the
	// earlier of the two still comes first
	await page.getByLabel('First tax year').selectOption('2026 to 2027');
	await expect(page.getByLabel('Second tax year').locator('option:checked')).toHaveText(
		'2025 to 2026'
	);
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('table', { name: 'Pay and deductions by tax year' })).toBeVisible();
	// A pattern meets the text with the markup's line breaks and indents still in it
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is £[\d,.]+ in\s+2025 to 2026 and £[\d,.]+ in\s+2026 to 2027, a change of [+-]?£[\d,.]+\./
	);

	// The change is the figure the page is for, so the headline states it, and on a small phone
	// all of it shows, with no table to scroll
	await page.setViewportSize({ width: SMALL_PHONE_WIDTH_PX, height: PHONE_HEIGHT_PX });
	const headline = page.getByRole('region', { name: /^Change in take-home pay/ });
	await headline.scrollIntoViewIfNeeded();
	await expect(headline.getByText(/^[+-]?£[\d,.]+$/)).toBeInViewport({ ratio: 1 });

	// On a phone each table is a list, so the Change column shows whole: neither the page nor a
	// table's own box scrolls sideways, down to the narrowest phone width
	for (const width of [PHONE_WIDTH_PX, REFLOW_WIDTH_PX]) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
		await expectNoSidewaysScroll(page);
		await expectTablesToFit(page);
	}
	// The list of the two years and the change has no averages, so it has no button for them.
	// Each year's own table has one, in the year's closed row
	await expect(page.getByRole('columnheader')).toHaveCount(3);
	await expect(page.getByRole('button', { name: /other periods/ })).toHaveCount(0);

	// The result is a new state with new content, so audit it as well
	await expectNoViolations(page);
});

test('should keep each year’s full results in a closed row that a click or a key opens', async ({
	page
}) => {
	await openPage(page, '/year-comparison');
	await page.getByLabel('Yearly salary').fill('36000');
	await page.getByLabel('First tax year').selectOption('2025 to 2026');
	await page.getByLabel('Second tax year').selectOption('2026 to 2027');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £36,000.00 on monthly pay, as the unit tests of the take-home results work it by hand for
	// 2026 to 2027: £2,453.44 on most payslips and £29,442.08 for the year. The rates that reach
	// this salary are the same in 2025 to 2026
	const earlier = page.getByRole('region', { name: '2025 to 2026', exact: true });
	const later = page.getByRole('region', { name: '2026 to 2027', exact: true });
	for (const year of [earlier, later]) {
		await expect(year.locator('details')).not.toHaveAttribute('open');
		await expect(year.locator('summary')).toHaveText(
			'Full breakdown £2,453.44 a month, £29,442.08 a year, tax code 1257L'
		);
		await expect(year.getByRole('table')).toBeHidden();
	}

	// A click opens one row and leaves the other closed
	await toggleSection(earlier, 'Full breakdown');
	await expect(earlier.locator('details')).toHaveAttribute('open');
	await expect(
		page.getByRole('table', { name: '2025 to 2026: pay and deductions by period' })
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: '2025 to 2026: tax owed for the year' })
	).toBeVisible();
	await expect(later.locator('details')).not.toHaveAttribute('open');

	// The keyboard reaches the other row and opens it, with Enter here and the space bar in the
	// test of the two jobs, whose rows are the same
	await later.locator('summary').focus();
	await page.keyboard.press('Enter');
	await expect(later.locator('details')).toHaveAttribute('open');
	const laterHeadline = page.getByRole('region', { name: '2026 to 2027: take-home pay' });
	await expect(laterHeadline.getByText('£2,453.44')).toBeVisible();
	await expect(laterHeadline.getByText('£29,442.08')).toBeVisible();

	// Open, each row holds a table, which on a phone is a list as the table above it is
	for (const width of [PHONE_WIDTH_PX, REFLOW_WIDTH_PX]) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
		await expectNoSidewaysScroll(page);
		await expectTablesToFit(page);
	}
	// Each year's list keeps its own averages behind its own button, so showing one year's
	// leaves the other's hidden
	await earlier.getByRole('button', { name: 'Show other periods (averages)' }).click();
	await expect(earlier.getByRole('columnheader', { name: 'Daily Average' })).toBeVisible();
	await expect(later.getByRole('button', { name: 'Show other periods (averages)' })).toBeVisible();
	await expect(later.getByRole('columnheader', { name: 'Daily Average' })).toHaveCount(0);

	// The open rows are a new state, so audit it in each theme
	await expectNoViolations(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expectNoViolations(page);

	// A new calculation builds the results again, so the rows opened above are closed
	await page.getByRole('button', { name: 'Calculate' }).click();
	for (const year of [earlier, later]) {
		await expect(year.locator('details')).not.toHaveAttribute('open');
	}
});

test('should show a bonus column in each year, paid on a payday both years have', async ({
	page
}) => {
	await openPage(page, '/year-comparison');
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByRole('radio', { name: 'Weekly', exact: true }).check();
	// Weekly paydays from Monday 6 April 2026 reach a 53rd in 2026 to 2027 and not in 2025 to 2026.
	// The form itself keeps the bonus to the ordinary paydays, which both years have, so this is
	// checked here rather than in a unit test
	await page.getByLabel('A payday').fill('2026-04-06');
	await toggleSection(page.locator('form'), 'Bonus');
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('5000');
	const paidWith = page.getByRole('combobox', { name: 'Paid with' });
	await expect(paidWith.locator('option')).toHaveCount(52);
	await expect(paidWith.locator('option', { hasText: /Extra payday/ })).toHaveCount(0);
	// The same with the year that has the extra payday in the first field
	await page.getByLabel('First tax year').selectOption('2026 to 2027');
	await expect(paidWith.locator('option')).toHaveCount(52);
	await expect(paidWith.locator('option', { hasText: /Extra payday/ })).toHaveCount(0);

	await page.getByRole('button', { name: 'Calculate' }).click();
	// Each year pays the bonus, so each year's table, in the row under the year, has its column
	for (const year of ['2025 to 2026', '2026 to 2027']) {
		await toggleSection(page.getByRole('region', { name: year, exact: true }), 'Full breakdown');
	}
	await expect(page.getByRole('columnheader', { name: /Bonus payday/ })).toHaveCount(2);

	await expectNoViolations(page);
});

test('should mark a wrong field and move focus to it', async ({ page }) => {
	await openPage(page, '/year-comparison');
	// A blank salary
	await page.getByRole('button', { name: 'Calculate' }).click();
	const salary = page.getByLabel('Yearly salary');
	await expect(salary).toBeFocused();
	await expect(salary).toHaveAttribute('aria-invalid', 'true');
	await expect(salary).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(AMOUNT_MISSING_MESSAGE))
	);
	// A description is read even from a hidden element, so check that the message shows too
	await expect(page.getByText(AMOUNT_MISSING_MESSAGE)).toBeVisible();
	await expect(page.getByRole('table', { name: 'Pay and deductions by tax year' })).toHaveCount(0);
	await expectNoViolations(page);

	// A D code that the years lack
	const message = noSuchDCodeMessage(2, false);
	await salary.fill('35000');
	await toggleSection(page.locator('form'), 'Tax code');
	const taxCode = page.getByLabel('Tax code');
	await taxCode.fill('D2');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toBeFocused();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
	await expect(taxCode).toHaveAccessibleDescription(new RegExp(RegExp.escape(message)));
	// Once, under the field, and not again in place of each year's results
	await expect(page.getByText(message)).toHaveCount(1);
	await expect(page.getByText(message)).toBeVisible();
	await expect(page.getByRole('table')).toHaveCount(0);

	await expectNoViolations(page);
});

test('should compare two years on the Scottish rates, which differ between them', async ({
	page
}) => {
	await openPage(page, '/year-comparison');
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByLabel('First tax year').selectOption('2025 to 2026');
	await page.getByLabel('Second tax year').selectOption('2026 to 2027');
	await page
		.getByRole('group', { name: 'Where you pay income tax' })
		.getByRole('radio', { name: 'Scotland' })
		.check();
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £35,000.00 on monthly pay with the code left blank, as the library works it out. Outside
	// Scotland the two years take home the same. The Scottish starter and basic bands are wider
	// in 2026 to 2027, so that year takes home £31.75 more
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is £28,675\.44 in\s+2025 to 2026 and £28,707\.19 in\s+2026 to 2027, a change of \+£31\.75\./
	);
	for (const year of ['2025 to 2026', '2026 to 2027']) {
		const results = page.getByRole('region', { name: year, exact: true });
		await expect(results.locator('summary')).toContainText('tax code S1257L');
		await toggleSection(results, 'Full breakdown');
		const headline = results.getByRole('region', { name: `${year}: take-home pay` });
		await expect(headline).toContainText('Payslips use tax code S1257L, worked out by the page.');
		await expect(headline).toContainText('Income tax is at the rates for Scotland.');
	}

	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
	await expectNoViolations(page);
});
