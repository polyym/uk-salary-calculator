import { expect, test } from '@playwright/test';
import { AMOUNT_MISSING_MESSAGE, REQUIRED_SALARY_PENSION_MESSAGE } from '#lib/errors.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import { expectNoSidewaysScroll, PHONE_HEIGHT_PX, REFLOW_WIDTH_PX } from './reflow.ts';
import { toggleSection } from './sections.ts';

// The main flow, then an audit of each state that shows something new. The unit tests in src/lib
// check the figures, and the rules of each module that has a test file beside it. Each search
// here is a quick one. The slowest the page allows took up to about a second on a recent desktop
// computer, as constants.ts records, and takes longer on a slower one, so no test here waits on it

test('should show the salary, how far payslips fall below the target and the results table', async ({
	page
}) => {
	await openPage(page, '/required-salary');
	// A target of £2,092 a month on Plan 2 in 2026 to 2027, where two months fall below the target,
	// each by £0.14, as the unit test for this input works out by hand
	await page.getByLabel('Monthly take-home you want').fill('2092');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await toggleSection(page.locator('form'), 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	// A pattern meets the text with the markup's line breaks and indents still in it
	await expect(page.getByRole('status')).toHaveText(/You need a salary of £[\d,]+ a\s+year\./);
	await expect(page.getByText(/Take-home pay for the year is £[\d,.]+, at least/)).toBeVisible();
	await expect(
		page.getByText(
			'Tax is not the same every month, so 2 of the 12 payslips take home up to £0.14 less than your target. The year as a whole meets it.'
		)
	).toBeVisible();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toBeVisible();

	// The results are wider than the empty form, so check the narrowest phone width as well
	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);

	// The result is a new state with new content, so audit it as well
	await expectNoViolations(page);
});

test('should mark a blank target and move focus to it', async ({ page }) => {
	await openPage(page, '/required-salary');
	await page.getByRole('button', { name: 'Calculate' }).click();
	const target = page.getByLabel('Monthly take-home you want');
	await expect(target).toBeFocused();
	await expect(target).toHaveAttribute('aria-invalid', 'true');
	await expect(target).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(AMOUNT_MISSING_MESSAGE))
	);
	// A description is read even from a hidden element, so check that the message shows too
	await expect(page.getByText(AMOUNT_MISSING_MESSAGE)).toBeVisible();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toHaveCount(0);

	await expectNoViolations(page);
});

test('should show the message in place of the results for a pension that makes take-home pay fall', async ({
	page
}) => {
	await openPage(page, '/required-salary');
	await page.getByLabel('Monthly take-home you want').fill('2000');
	const form = page.locator('form');
	await toggleSection(form, 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('checkbox', { name: 'Postgraduate loan' }).check();
	// Relief at source of 30% with both loans makes take-home pay fall as the salary rises
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Personal pension' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('30');
	await page.getByRole('button', { name: 'Calculate' }).click();
	// Every field's alert is on the page while empty, so look for the one with a message
	await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveText(
		REQUIRED_SALARY_PENSION_MESSAGE
	);
	await expect(page.getByRole('status')).toHaveText('');
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toHaveCount(0);

	await expectNoViolations(page);
});

test('should find the salary on the Scottish rates', async ({ page }) => {
	await openPage(page, '/required-salary');
	await page.getByLabel('Monthly take-home you want').fill('2500');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await page
		.getByRole('group', { name: 'Where you pay income tax' })
		.getByRole('radio', { name: 'Scotland' })
		.check();
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £2,500.00 a month in 2026 to 2027, as the library works it out: a Scottish taxpayer needs
	// £36,821, on which S1257L takes £4,881.38 of income tax and National Insurance is £1,939.56,
	// leaving £30,000.10. Outside Scotland the same target needs £36,775
	await expect(page.getByRole('status')).toHaveText(/You need a salary of £36,821 a\s+year\./);
	// Month 7 takes home £2,499.82 and every other month £2,500.02 or £2,500.03, so one falls short
	await expect(
		page.getByText(
			'Tax is not the same every month, so 1 of the 12 payslips takes home £0.18 less than your target. The year as a whole meets it.'
		)
	).toBeVisible();
	const results = page.getByRole('region', { name: 'On a salary of £36,821' });
	await expect(results).toContainText('Payslips use tax code S1257L, worked out by the page.');
	await expect(results).toContainText('Income tax is at the rates for Scotland.');
});

test('should say nothing of a shortfall when no payslip is set against the target or falls below it', async ({
	page
}) => {
	await openPage(page, '/required-salary');
	// £1,000.00 a month in 2026 to 2027 needs £12,000, below the personal allowance and the point
	// where National Insurance starts, so every month takes home the same £1,000.00
	await page.getByLabel('Monthly take-home you want').fill('1000');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	const calculate = page.getByRole('button', { name: 'Calculate' });
	await calculate.click();
	await expect(page.getByRole('status')).toHaveText(/You need a salary of £12,000 a\s+year\./);
	const results = page.locator('.results');
	const shortfall = results.getByText(/less than your target/);
	await expect(shortfall).toHaveCount(0);
	// Monthly pay never has an extra payday, so the note about one shows for other pay alone
	const extraPaydayNote = results.getByText('The search uses a tax year with no extra payday.');
	await expect(extraPaydayNote).toHaveCount(0);

	// A weekly payslip is not a month's pay, so none is set against the monthly target. £2,092.00
	// a month leaves most monthly payslips short
	await page.getByLabel('Monthly take-home you want').fill('2092');
	await page.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await calculate.click();
	await expect(page.getByRole('status')).toHaveText(/You need a salary of £29,974 a\s+year\./);
	await expect(shortfall).toHaveCount(0);
	await expect(extraPaydayNote).toBeVisible();
});
