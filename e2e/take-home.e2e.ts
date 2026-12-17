import { expect, test } from '@playwright/test';
import {
	AMOUNT_FORMAT_MESSAGE,
	AMOUNT_MISSING_MESSAGE,
	HOURS_PER_WEEK_MESSAGE,
	noSuchDCodeMessage,
	OVERTIME_HOURS_MESSAGE,
	OVERTIME_MULTIPLE_MESSAGE,
	payCapMessage,
	PENSION_OVER_PAY_MESSAGE,
	PENSION_RATE_MESSAGE,
	TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE,
	TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE
} from '#lib/errors.ts';
import { TAKE_HOME_LABEL } from '#lib/calculators/results.ts';
import { must } from '#lib/testing.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import {
	DESKTOP_WINDOW_PX,
	expectNoSidewaysScroll,
	expectTablesToFit,
	PHONE_HEIGHT_PX,
	PHONE_WIDTH_PX,
	REFLOW_WIDTH_PX
} from './reflow.ts';
import { toggleSection } from './sections.ts';

// The main flow, then an audit of each state that shows something new. The unit tests in src/lib
// check the figures, and the rules of each module that has a test file beside it

const COLOR_SCHEMES: readonly ('light' | 'dark')[] = ['light', 'dark'];

// A common Android phone's width, between the narrowest width checked and the usual phone's
const NARROW_PHONE_WIDTH_PX = 360;
const PHONE_WIDTHS_PX = [REFLOW_WIDTH_PX, NARROW_PHONE_WIDTH_PX, PHONE_WIDTH_PX];

// The words on the button that a phone's list of results keeps its averages behind
const SHOW_AVERAGES = 'Show other periods (averages)';
const HIDE_AVERAGES = 'Hide other periods';

test('should show the results table for a salary and bring the results into view', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	// Two loans, a pension and a bonus, so that the results run well past the height of the
	// desktop window in any common font. Beside the form, scrolling only as far as it must would
	// then leave their start out of view
	const form = page.locator('form');
	await toggleSection(form, 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('checkbox', { name: 'Postgraduate loan' }).check();
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Automatic enrolment' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	await toggleSection(form, 'Bonus');
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('2000');
	// Calculate at the foot of the window, as after scrolling down the form. On a phone the results
	// then arrive below the window, and beside the form they start above it
	const calculate = page.getByRole('button', { name: 'Calculate' });
	await calculate.evaluate((button) => {
		button.scrollIntoView({ block: 'end', behavior: 'instant' });
	});
	await calculate.click();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toBeVisible();
	// The headline's heading, which starts the results, whether they are under the form or beside
	// it. Nearly all of it, as a scroll stops on a whole device pixel and can leave a fraction of
	// one out of view
	await expect(page.getByRole('heading', { name: 'Your take-home pay' })).toBeInViewport({
		ratio: 0.9
	});
	await expect(page.getByText(/worked out by the page\./)).toBeVisible();
	// The shares of gross pay, each written out under the bar that draws them
	const shares = page.getByRole('region', { name: "Where the year's gross pay goes" });
	await expect(shares.getByRole('listitem').filter({ hasText: 'Take-home pay' })).toHaveText(
		/£[\d,.]+ \([\d.]+%\)/
	);
	await expect(shares.getByRole('listitem')).toHaveCount(6);

	// The result is a new state with new content, so audit it as well, in each theme. The theme
	// follows the device until the visitor chooses one
	await expectNoViolations(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expectNoViolations(page);
});

test('should show a line for each loan ticked and for the pension', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	const form = page.locator('form');
	await toggleSection(form, 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('checkbox', { name: 'Postgraduate loan' }).check();
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Automatic enrolment' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('rowheader', { name: 'Pension', exact: true })).toBeVisible();
	await expect(page.getByRole('rowheader', { name: 'Student loan' })).toBeVisible();
	await expect(page.getByRole('rowheader', { name: 'Postgraduate loan' })).toBeVisible();
	// A pattern meets the text with the markup's line break and indent still in it
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is £[\d,.]+ on a payslip and\s+£[\d,.]+ for the year\./
	);

	// The new fields and lines widen the page, so check the narrowest phone width as well
	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);

	await expectNoViolations(page);
});

test('should show the Plan 5 note in a year before its repayments began', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByLabel('Tax year').selectOption('2025 to 2026');
	await toggleSection(page.locator('form'), 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 5' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('rowheader', { name: 'Student loan' })).toBeVisible();
	await expect(page.getByText(/Plan 5 repayments began on 6 April 2026, so/)).toBeVisible();

	await expectNoViolations(page);
});

test('should offer and show the extra payday of a weekly year that has one', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	// Weekly and four-weekly paydays from Monday 6 April 2026 each reach an extra payday
	const paydayDate = page.getByLabel('A payday');
	await paydayDate.fill('2026-04-06');

	// The bonus list keeps the extra payday as its pick while the paydays change, and while a
	// change takes the extra payday away. The unit tests check where each pick lands; this checks
	// that the list shows it. Weekly pay's extra payday is its 53rd
	const bonus = page.getByRole('textbox', { name: 'Bonus', exact: true });
	const paidWith = page.getByRole('combobox', { name: 'Paid with' });
	await toggleSection(page.locator('form'), 'Bonus');
	await bonus.fill('5000');
	await page.getByRole('radio', { name: 'Four-weekly', exact: true }).check();
	// The option names four-weekly pay's extra payday by its tax week and date. Browsers' date
	// formats can differ on the comma after the weekday, so the pattern allows either
	const fourWeeklyExtraPayday = paidWith.getByRole('option', {
		name: /^Extra payday \(week 56, Monday,? 5 April 2027\)$/
	});
	await paidWith.selectOption(must(await fourWeeklyExtraPayday.getAttribute('value')));
	await page.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await expect(paidWith).toHaveValue('53');
	await paydayDate.fill('');
	await expect(paidWith.getByRole('option', { name: /^Extra payday/ })).toHaveCount(0);
	await paydayDate.fill('2026-04-06');
	await expect(paidWith).toHaveValue('53');

	// With no bonus, the extra payday has a column of its own
	await bonus.fill('');
	await page.getByRole('button', { name: 'Calculate' }).click();
	const extraPayday = page.getByRole('columnheader', { name: /Extra payday/ });
	await expect(extraPayday).toBeVisible();

	// On a phone the table is a list, a block for each column. Each line has its name beside its
	// amount. The year, the weekly payslip and the extra payday show, and the averages wait
	// behind their button
	await page.setViewportSize({ width: PHONE_WIDTH_PX, height: PHONE_HEIGHT_PX });
	const table = page.getByRole('table', { name: 'Pay and deductions by period' });
	await expect(
		table.locator('td').getByText(TAKE_HOME_LABEL, { exact: true }).first()
	).toBeVisible();
	await expect(table.getByRole('columnheader')).toHaveCount(3);
	await expect(table.getByRole('columnheader', { name: 'Weekly Payslip' })).toBeVisible();
	await expect(extraPayday).toBeVisible();
	// Once shown, the averages come after the weekly payslips, though the table has the monthly
	// average first
	await page.getByRole('button', { name: SHOW_AVERAGES }).click();
	const firstAverage = page.getByRole('columnheader', { name: 'Monthly Average' });
	expect(must(await extraPayday.boundingBox()).y).toBeLessThan(
		must(await firstAverage.boundingBox()).y
	);

	// The payday field and the extra column are both new, so audit this state too
	await expectNoViolations(page);
});

test('should show the notes for a typed Welsh week 1 or month 1 code', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('30000');
	await toggleSection(page.locator('form'), 'Tax code');
	await page.getByLabel('Tax code').fill('c1257l m1');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(
		page.getByText(/Payslips use tax code C1257L M1, the code you entered\./)
	).toBeVisible();
	await expect(page.getByText(/works out each payday on its own/)).toBeVisible();
	await expect(page.getByText(/means Welsh rates/)).toBeVisible();

	// The notes and the typed code's note under the tax owed are new content, so audit them
	await expectNoViolations(page);
});

test('should name the payslips the overriding limit held tax back on', async ({ page }) => {
	await openPage(page, '/take-home');
	// A K code on low pay asks for more tax than half of each payday's pay
	await page.getByLabel('Yearly salary').fill('5000');
	await toggleSection(page.locator('form'), 'Tax code');
	await page.getByLabel('Tax code').fill('K2000');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByText(/month 1 to month 12 take less tax/)).toBeVisible();
	// Each payslip takes £208.33, half of the month's £416.67 cut to the penny, which is £2,499.96
	// over the year. £5,000.00 is below the personal allowance, so no tax is owed for the year
	await expect(page.getByRole('region', { name: 'Tax owed for the year' })).toContainText(
		'Overpaid: £2,499.96. Payslips take £2,499.96 more than the tax owed for the year. HMRC may repay it after the year ends, or may leave a small amount alone.'
	);

	await expectNoViolations(page);
});

test('should show every pension field and the relief added at source', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('60000');
	const form = page.locator('form');
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Employer scheme' }).check();
	// A percentage on an employer scheme shows the relief method and the base as well
	await expect(page.getByRole('group', { name: 'Tax relief' })).toBeVisible();
	await expect(page.getByRole('group', { name: 'Percentage of' })).toBeVisible();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	await expectNoViolations(page);

	await page.getByRole('radio', { name: 'Relief at source' }).check();
	await page.getByRole('radio', { name: 'A fixed amount' }).check();
	await page.getByRole('textbox', { name: 'Amount' }).fill('200');
	await expect(page.getByRole('group', { name: 'How often' })).toBeVisible();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(
		page.getByRole('rowheader', { name: 'Tax relief added to your pension' })
	).toBeVisible();
	// £60,000 reaches the higher rate, so some relief is left to claim
	await expect(page.getByText('Pension tax relief to claim')).toBeVisible();
	const codeNote = page.getByText('HMRC may already give this relief through your tax code.');
	await expect(codeNote).toHaveCount(0);
	await expectNoViolations(page);

	// A typed code may already hold the relief, so the line gains a note
	await toggleSection(form, 'Tax code');
	await page.getByLabel('Tax code').fill('1257L');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(codeNote).toBeVisible();
	await expectNoViolations(page);

	// The percentage and the amount are each kept while other choices hide them
	await page.getByRole('radio', { name: 'No pension' }).check();
	await page.getByRole('radio', { name: 'Employer scheme' }).check();
	await expect(page.getByRole('textbox', { name: 'Amount' })).toHaveValue('200');
	await page.getByRole('radio', { name: 'A percentage' }).check();
	await expect(page.getByRole('textbox', { name: 'Percentage' })).toHaveValue('5');
});

test('should note when pay is too low to be enrolled automatically', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('9000');
	await toggleSection(page.locator('form'), 'Pension');
	await page.getByRole('radio', { name: 'Automatic enrolment' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	await page.getByRole('button', { name: 'Calculate' }).click();
	// The help says that one can ask to join as well, so match the note's own words
	await expect(page.getByText(/enrol\s+you\s+in\s+its\s+pension\s+automatically/)).toBeVisible();

	await expectNoViolations(page);
});

test('should show a column for the bonus payday and the pensionable tick', async ({ page }) => {
	await openPage(page, '/take-home');
	// A salary of six figures, whose amounts make the widest columns most people will see
	await page.getByLabel('Yearly salary').fill('136000');
	const form = page.locator('form');
	await toggleSection(form, 'Pension');
	await toggleSection(form, 'Bonus');
	await page.getByRole('radio', { name: 'Employer scheme' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	// A percentage of gross pay is the one pension a bonus can change, so the tick shows
	const pensionable = page.getByRole('checkbox', { name: 'Bonus is pensionable' });
	await expect(pensionable).toBeVisible();
	const paidWith = page.getByRole('combobox', { name: 'Paid with' });
	await expect(paidWith).toHaveCount(0);
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('5000');
	await expect(paidWith).toHaveValue('12');
	await pensionable.check();
	await expectNoViolations(page);

	// A fixed amount is the same whatever the bonus, so the tick goes
	await page.getByRole('radio', { name: 'A fixed amount' }).check();
	await page.getByRole('textbox', { name: 'Amount' }).fill('200');
	await expect(pensionable).toHaveCount(0);
	await expectNoViolations(page);

	await paidWith.selectOption({ label: 'Payday 6 (month 6)' });
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('columnheader', { name: /Bonus payday/ })).toBeVisible();
	// The help speaks of an early bonus too, so match the note's own words
	await expect(page.getByText(/or give some back, for a while/)).toBeVisible();
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is £[\d,.]+ on a payslip and\s+£[\d,.]+ for the year\./
	);

	// Beside the form on a desktop the table fits with its bonus column, and scrolls nowhere
	await page.setViewportSize(DESKTOP_WINDOW_PX);
	await expectTablesToFit(page);
	// On a phone the table is a list, which no column can widen: neither the page nor a table's
	// own box scrolls sideways, down to the narrowest phone width
	for (const width of [PHONE_WIDTH_PX, REFLOW_WIDTH_PX]) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
		await expectNoSidewaysScroll(page);
		await expectTablesToFit(page);
	}

	await expectNoViolations(page);
});

test('should note that a loan refund can be asked for after a bonus', async ({ page }) => {
	await openPage(page, '/take-home');
	// The bonus month repays Plan 2, but the year's £27,000 is below its £29,385 threshold
	await page.getByLabel('Yearly salary').fill('24000');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	const form = page.locator('form');
	await toggleSection(form, 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await toggleSection(form, 'Bonus');
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('3000');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('heading', { name: 'Student loans for the year' })).toBeVisible();

	await expectNoViolations(page);
});

test('should show every overtime field beside a bonus and both pensionable ticks', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	const form = page.locator('form');
	await toggleSection(form, 'Pension');
	await toggleSection(form, 'Bonus');
	await toggleSection(form, 'Overtime');
	await page.getByRole('radio', { name: 'Employer scheme' }).check();
	await page.getByRole('textbox', { name: 'Percentage' }).fill('5');
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('5000');
	await expect(page.getByRole('combobox', { name: 'Paid with' })).toBeVisible();
	await expect(page.getByRole('checkbox', { name: 'Bonus is pensionable' })).toBeVisible();

	const overtime = page.getByRole('group', { name: 'Overtime', exact: true });
	await overtime.getByRole('radio', { name: 'Hours at a higher rate' }).check();
	const firstRate = overtime.getByRole('group', { name: 'First overtime rate' });
	const secondRate = overtime.getByRole('group', { name: 'Second overtime rate' });
	await firstRate.getByRole('textbox', { name: 'Hours a month' }).fill('10');
	await secondRate.getByRole('textbox', { name: 'Hours a month' }).fill('4');
	await expect(firstRate.getByRole('textbox', { name: 'Times your hourly pay' })).toHaveValue(
		'1.5'
	);
	await expect(secondRate.getByRole('textbox', { name: 'Times your hourly pay' })).toHaveValue('2');
	await expect(overtime.getByRole('textbox', { name: 'Hours a week' })).toHaveValue('37.5');
	const pensionable = overtime.getByRole('checkbox', { name: 'Overtime is pensionable' });
	await pensionable.check();
	await expectNoViolations(page);

	// A fixed pension is the same whatever the overtime, so the tick goes
	await page.getByRole('radio', { name: 'A fixed amount' }).check();
	await page
		.getByRole('group', { name: 'Pension', exact: true })
		.getByRole('textbox', { name: 'Amount' })
		.fill('200');
	await expect(pensionable).toHaveCount(0);
	await expectNoViolations(page);

	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toBeVisible();

	// A set amount takes the place of the rates and the hours a week
	await overtime.getByRole('radio', { name: 'A set amount' }).check();
	await expect(firstRate).toHaveCount(0);
	await expect(overtime.getByRole('textbox', { name: 'Hours a week' })).toHaveCount(0);
	await overtime.getByRole('textbox', { name: 'Amount' }).fill('100');
	await overtime.getByRole('radio', { name: 'A week' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay is £[\d,.]+ on a payslip and\s+£[\d,.]+ for the year\./
	);

	await expectNoViolations(page);
});

test('should mark each wrong field in turn and move focus to it', async ({ page }) => {
	await openPage(page, '/take-home');
	// Each message arrives in an alert already on the page, as a screen reader may miss one that
	// arrives holding its message
	const alerts = page.getByRole('alert');

	// A blank salary
	let alertCount = await alerts.count();
	await page.getByRole('button', { name: 'Calculate' }).click();
	const salary = page.getByLabel('Yearly salary');
	await expect(salary).toBeFocused();
	await expect(salary).toHaveAttribute('aria-invalid', 'true');
	await expect(salary).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(AMOUNT_MISSING_MESSAGE))
	);
	// A description is read even from a hidden element, so check that the message shows too
	await expect(page.getByText(AMOUNT_MISSING_MESSAGE)).toBeVisible();
	await expect(alerts).toHaveCount(alertCount);
	await expectNoViolations(page);

	// A D code the year lacks
	const message = noSuchDCodeMessage(2, false);
	await salary.fill('30000');
	const form = page.locator('form');
	await toggleSection(form, 'Tax code');
	const taxCode = page.getByLabel('Tax code');
	await taxCode.fill('D2');
	alertCount = await alerts.count();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toBeFocused();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
	await expect(taxCode).toHaveAccessibleDescription(new RegExp(RegExp.escape(message)));
	// Every field's alert is on the page while empty, so look for those with a message: the
	// field's alone, and none in place of the results
	await expect(alerts.filter({ hasText: /./ })).toHaveText(message);
	await expect(page.getByText(message)).toBeVisible();
	await expect(alerts).toHaveCount(alertCount);
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toHaveCount(0);
	await expectNoViolations(page);

	// A blank pension percentage
	await taxCode.fill('');
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Employer scheme' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	const percentage = page.getByRole('textbox', { name: 'Percentage' });
	await expect(percentage).toBeFocused();
	await expect(percentage).toHaveAttribute('aria-invalid', 'true');
	await expect(percentage).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(PENSION_RATE_MESSAGE))
	);
	await expect(page.getByText(PENSION_RATE_MESSAGE)).toBeVisible();
	await expectNoViolations(page);

	// A bonus that is not a number
	await page.getByRole('radio', { name: 'No pension' }).check();
	await toggleSection(form, 'Bonus');
	const bonus = page.getByRole('textbox', { name: 'Bonus', exact: true });
	await bonus.fill('five hundred');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(bonus).toBeFocused();
	await expect(bonus).toHaveAttribute('aria-invalid', 'true');
	await expect(bonus).toHaveAccessibleDescription(new RegExp(RegExp.escape(AMOUNT_FORMAT_MESSAGE)));
	await expect(page.getByText(AMOUNT_FORMAT_MESSAGE)).toBeVisible();

	// The message's colour differs by theme, so audit it in each
	await expectNoViolations(page);
	await page.emulateMedia({ colorScheme: 'dark' });
	await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
	await expectNoViolations(page);
});

test('should open a closed section to show a wrong field inside it, and move focus there', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('30000');
	const form = page.locator('form');
	const section = form.locator('details').filter({ has: page.getByLabel('Tax code') });
	await expect(section.locator('summary')).toContainText('Worked out by the page');
	await toggleSection(form, 'Tax code');
	const taxCode = page.getByLabel('Tax code');
	await taxCode.fill('d2');
	await toggleSection(form, 'Tax code');
	// Closed, the section still shows what its field holds
	await expect(taxCode).toBeHidden();
	await expect(section.locator('summary')).toContainText('D2');

	const message = noSuchDCodeMessage(2, false);
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(section).toHaveAttribute('open');
	await expect(taxCode).toBeFocused();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByText(message)).toBeVisible();
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toHaveCount(0);

	await expectNoViolations(page);
});

test('should mark each wrong overtime field in turn and move focus to it', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	await toggleSection(page.locator('form'), 'Overtime');
	const overtime = page.getByRole('group', { name: 'Overtime', exact: true });

	// Blank hours on every rate
	await overtime.getByRole('radio', { name: 'Hours at a higher rate' }).check();
	const firstRate = overtime.getByRole('group', { name: 'First overtime rate' });
	const hours = firstRate.getByRole('textbox', { name: 'Hours a month' });
	const multiple = firstRate.getByRole('textbox', { name: 'Times your hourly pay' });
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(hours).toBeFocused();
	await expect(hours).toHaveAttribute('aria-invalid', 'true');
	await expect(hours).toHaveAccessibleDescription(OVERTIME_HOURS_MESSAGE);
	await expect(page.getByText(OVERTIME_HOURS_MESSAGE)).toBeVisible();
	await expectNoViolations(page);

	// Blank hours a week, once a rate has hours
	await hours.fill('10');
	const hoursPerWeek = overtime.getByRole('textbox', { name: 'Hours a week' });
	await hoursPerWeek.fill('');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(hoursPerWeek).toBeFocused();
	await expect(hoursPerWeek).toHaveAttribute('aria-invalid', 'true');
	await expect(hoursPerWeek).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(HOURS_PER_WEEK_MESSAGE))
	);
	await expect(hours).toHaveAttribute('aria-invalid', 'false');
	await expectNoViolations(page);

	// A multiple that is not a number, which comes before the hours a week, so takes focus
	await multiple.fill('x');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(multiple).toBeFocused();
	await expect(multiple).toHaveAttribute('aria-invalid', 'true');
	await expect(page.getByText(OVERTIME_MULTIPLE_MESSAGE)).toBeVisible();
	await expectNoViolations(page);

	// Typing both right clears their messages, and the results show
	await multiple.fill('1.5');
	await hoursPerWeek.fill('37.5');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(multiple).toHaveAttribute('aria-invalid', 'false');
	await expect(page.getByText(OVERTIME_MULTIPLE_MESSAGE)).toHaveCount(0);
	await expect(hoursPerWeek).toHaveAttribute('aria-invalid', 'false');
	await expect(page.getByText(HOURS_PER_WEEK_MESSAGE)).toHaveCount(0);
	await expect(page.getByRole('table', { name: 'Pay and deductions by period' })).toBeVisible();

	// A blank set amount
	await overtime.getByRole('radio', { name: 'A set amount' }).check();
	const amount = overtime.getByRole('textbox', { name: 'Amount' });
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(amount).toBeFocused();
	await expect(amount).toHaveAttribute('aria-invalid', 'true');
	await expect(amount).toHaveAccessibleDescription(AMOUNT_MISSING_MESSAGE);
	await expect(page.getByText(AMOUNT_MISSING_MESSAGE)).toBeVisible();

	await expectNoViolations(page);
});

test('should show the message in place of the results for a pension over the pay or pay over the cap', async ({
	page
}) => {
	await openPage(page, '/take-home');
	// Every field's alert is on the page while empty, so look for the one with a message
	const failure = page.getByRole('alert').filter({ hasText: /./ });
	const table = page.getByRole('table', { name: 'Pay and deductions by period' });

	// A pension more than the pay
	await page.getByLabel('Yearly salary').fill('24000');
	const form = page.locator('form');
	await toggleSection(form, 'Pension');
	await page.getByRole('radio', { name: 'Personal pension' }).check();
	// The type sets relief at source, so the type group says so in place of a choice
	await expect(page.getByRole('group', { name: 'Type', exact: true })).toHaveAccessibleDescription(
		/always uses relief at source/
	);
	await page.getByRole('radio', { name: 'A fixed amount' }).check();
	await page.getByRole('textbox', { name: 'Amount' }).fill('2500');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(failure).toHaveText(PENSION_OVER_PAY_MESSAGE);
	await expect(table).toHaveCount(0);
	await expectNoViolations(page);

	// A salary and bonus over the cap, with no pension
	await page.getByRole('radio', { name: 'No pension' }).check();
	await page.getByLabel('Yearly salary').fill('9000000');
	await toggleSection(form, 'Bonus');
	await page.getByRole('textbox', { name: 'Bonus', exact: true }).fill('1000000.01');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(failure).toHaveText(payCapMessage('£10,000,000.00'));
	await expect(table).toHaveCount(0);

	await expectNoViolations(page);
});

test('should work out a Scottish salary on the Scottish rates', async ({ page }) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('45000');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	const nation = page.getByRole('group', { name: 'Where you pay income tax' });
	await expect(
		nation.getByRole('radio', { name: 'England, Wales or Northern Ireland' })
	).toBeChecked();
	await nation.getByRole('radio', { name: 'Scotland' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £45,000.00 on monthly pay in 2026 to 2027, with the code left blank, as the library works it
	// out: S1257L takes £6,877.85 of income tax over the year and National Insurance is
	// £2,593.92, which leaves £35,528.23, and £2,960.55 on most payslips. The tax owed for the
	// year, on taxable income of £32,430.00, is 753.73 + 2,597.80 + 2,968.56 + 561.96 =
	// £6,882.05, which is £4.20 more than the payslips take
	const headline = page.getByRole('region', { name: 'Your take-home pay' });
	await expect(headline.getByText('£2,960.55')).toBeVisible();
	await expect(headline.getByText('£35,528.23')).toBeVisible();
	await expect(headline).toContainText('Payslips use tax code S1257L, worked out by the page.');
	await expect(headline).toContainText('Income tax is at the rates for Scotland.');
	const taxOwed = page.getByRole('region', { name: 'Tax owed for the year' });
	await expect(taxOwed).toContainText(
		'Underpaid: £4.20. Payslips take £4.20 less than the tax owed for the year. HMRC may collect it after the year ends, or may leave a small amount alone.'
	);
	for (const [term, amount] of [
		['Tax at 19% on £3,967.00', '£753.73'],
		['Tax at 20% on £12,989.00', '£2,597.80'],
		['Tax at 21% on £14,136.00', '£2,968.56'],
		['Tax at 42% on £1,338.00', '£561.96'],
		['Total tax', '£6,882.05']
	]) {
		await expect(taxOwed.getByRole('term').filter({ hasText: term })).toBeVisible();
		await expect(taxOwed.getByRole('definition').filter({ hasText: amount })).toBeVisible();
	}

	// The help follows the nation picked, as it follows the tax year
	const help = page.getByRole('region', { name: 'How the figures are worked out' });
	await help.getByRole('heading', { name: 'Tax code' }).click();
	await expect(help).toContainText('SBR at 20%, SD0 at 21%, SD1 at 42%, SD2 at 45% and SD3 at 48%');
	// Both nations' rates, whichever is picked
	await help.getByRole('heading', { name: 'Income tax rates' }).click();
	const scottishRates = help.getByRole('table', { name: 'Scotland' });
	await expect(scottishRates.getByRole('row', { name: /Starter rate/ })).toHaveText(
		/19%\s*Up to £3,967/
	);
	await expect(
		help.getByRole('table', { name: 'England, Wales and Northern Ireland' }).getByRole('row')
	).toHaveCount(4);

	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
	await expectNoViolations(page);
});

test('should work the emergency code on the rest-of-UK rates with Scotland chosen', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	const nation = page.getByRole('group', { name: 'Where you pay income tax' });
	await nation.getByRole('radio', { name: 'Scotland' }).check();
	await toggleSection(page.locator('form'), 'Tax code');
	const taxCode = page.getByLabel('Tax code');
	await expect(taxCode).toHaveAccessibleDescription(/such as S1257L or 1257L M1/);
	await taxCode.fill('1257L M1');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// £36,000.00 on monthly pay in 2026 to 2027, as the library's tests work it by hand. The
	// emergency code has no S, so each payslip takes £1,951 × 20% = £390.20 at the rest-of-UK
	// rates, £4,682.40 over the year. The tax owed for the year is at the Scottish rates, on
	// taxable income of £23,430.00: 753.73 + 2,597.80 + 1,359.54 = £4,711.07, which is £28.67
	// more than the payslips take
	const headline = page.getByRole('region', { name: 'Your take-home pay' });
	await expect(headline).toContainText('Payslips use tax code 1257L M1, the code you entered.');
	await expect(headline).toContainText(
		'The code has no S, so payslips take income tax at the rates for England, Wales and Northern Ireland. The tax owed for the year is at the rates for Scotland.'
	);
	const incomeTax = page
		.getByRole('table', { name: 'Pay and deductions by period' })
		.getByRole('row', { name: /^Income tax/ });
	await expect(incomeTax).toContainText('£4,682.40');
	await expect(incomeTax).toContainText('£390.20');
	const taxOwed = page.getByRole('region', { name: 'Tax owed for the year' });
	await expect(taxOwed).toContainText('Underpaid: £28.67.');
	for (const [term, amount] of [
		['Tax at 19% on £3,967.00', '£753.73'],
		['Tax at 20% on £12,989.00', '£2,597.80'],
		['Tax at 21% on £6,474.00', '£1,359.54'],
		['Total tax', '£4,711.07']
	]) {
		await expect(taxOwed.getByRole('term').filter({ hasText: term })).toBeVisible();
		await expect(taxOwed.getByRole('definition').filter({ hasText: amount })).toBeVisible();
	}

	const help = page.getByRole('region', { name: 'How the figures are worked out' });
	await help.getByRole('heading', { name: 'Tax code' }).click();
	await expect(help).toContainText(
		'As it has no S, its payslips take tax at the rates for England, Wales and Northern Ireland.'
	);

	await expectNoViolations(page);
});

test('should turn away a tax code that disagrees with where income tax is paid', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('45000');
	const nation = page.getByRole('group', { name: 'Where you pay income tax' });
	const taxCode = page.getByLabel('Tax code');
	const table = page.getByRole('table', { name: 'Pay and deductions by period' });

	// A Scottish code without Scotland chosen. The field is in a closed section, which the
	// message opens
	await toggleSection(page.locator('form'), 'Tax code');
	await taxCode.fill('S1257L');
	await toggleSection(page.locator('form'), 'Tax code');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toBeFocused();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
	await expect(taxCode).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE))
	);
	await expect(page.getByText(TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE)).toBeVisible();
	await expect(table).toHaveCount(0);
	await expectNoViolations(page);

	// The message says how to put it right: choosing Scotland makes the same code good
	await nation.getByRole('radio', { name: 'Scotland' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'false');
	await expect(page.getByText('Payslips use tax code S1257L, the code you entered.')).toBeVisible();

	// With Scotland chosen, a code with no S that is not the emergency code
	await taxCode.fill('1257L');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toBeFocused();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'true');
	await expect(taxCode).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE))
	);
	await expect(page.getByText(TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE)).toBeVisible();
	await expect(table).toHaveCount(0);
	await expectNoViolations(page);

	// NT belongs to no nation, so it is taken with Scotland chosen
	await taxCode.fill('NT');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(taxCode).toHaveAttribute('aria-invalid', 'false');
	await expect(table).toBeVisible();
});

test('should keep the averages behind one button on a phone, and show every column on a desktop', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	await page.getByRole('button', { name: 'Calculate' }).click();
	const table = page.getByRole('table', { name: 'Pay and deductions by period' });
	const headers = table.getByRole('columnheader');
	const button = page.getByRole('button', { name: /other periods/ });
	// £36,000.00 on monthly pay, as the unit tests of the take-home results work it by hand: the
	// year's take-home pay of £29,442.08 over 52 weeks is £566.19, the weekly average
	const weeklyAverage = table.getByRole('cell', { name: '£566.19', exact: true });

	// Beside the form the table has room for its six columns, so it has no button
	await page.setViewportSize(DESKTOP_WINDOW_PX);
	await expect(headers).toHaveCount(6);
	await expect(weeklyAverage).toBeVisible();
	await expect(button).toHaveCount(0);

	// On a phone the list holds the year and the monthly payslip. The averages are out of sight
	// and out of a screen reader's table until the button under those two is pressed
	await page.setViewportSize({ width: PHONE_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expect(button).toHaveAccessibleName(SHOW_AVERAGES);
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(button).toHaveAttribute('aria-controls', must(await table.getAttribute('id')));
	await expect(headers).toHaveCount(2);
	await expect(table.getByRole('columnheader', { name: 'Yearly All payslips' })).toBeVisible();
	const payslips = table.getByRole('columnheader', { name: 'Monthly Payslip' });
	await expect(payslips).toBeVisible();
	await expect(weeklyAverage).toHaveCount(0);
	expect(must(await button.boundingBox()).y).toBeGreaterThan(must(await payslips.boundingBox()).y);
	// A screen reader follows the page's own order, where the button is the control just before
	// the table, so that the averages it shows come after it
	await expect(table.locator('xpath=preceding::button[1]')).toHaveAccessibleName(SHOW_AVERAGES);

	// A press shows the four averages under the button, which stays where it is
	await button.scrollIntoViewIfNeeded();
	const buttonY = must(await button.boundingBox()).y;
	await button.click();
	await expect(button).toHaveAccessibleName(HIDE_AVERAGES);
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await expect(headers).toHaveCount(6);
	await expect(weeklyAverage).toBeVisible();
	expect(must(await button.boundingBox()).y).toBe(buttonY);
	expect(must(await weeklyAverage.boundingBox()).y).toBeGreaterThan(buttonY);

	// The keyboard works the button as well. Tab reaches it from Calculate, the control before
	// it, then Enter hides the averages and the space bar shows them
	await page.getByRole('button', { name: 'Calculate' }).focus();
	await page.keyboard.press('Tab');
	await expect(button).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(button).toHaveAttribute('aria-expanded', 'false');
	await expect(headers).toHaveCount(2);
	await page.keyboard.press('Space');
	await expect(button).toHaveAttribute('aria-expanded', 'true');
	await expect(headers).toHaveCount(6);

	// Paper has no button to press, so print shows every block even with the averages hidden
	await button.click();
	await expect(headers).toHaveCount(2);
	await page.emulateMedia({ media: 'print' });
	await expect(headers).toHaveCount(6);
	await expect(button).toHaveCount(0);
});

test('should fit a phone and pass the audit with the averages hidden and shown', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await page.getByLabel('Yearly salary').fill('36000');
	await page.getByRole('button', { name: 'Calculate' }).click();
	const headers = page
		.getByRole('table', { name: 'Pay and deductions by period' })
		.getByRole('columnheader');

	// Hidden first, as the list starts, and then shown. Each is audited in each theme, which
	// follows the device until the visitor chooses one
	for (const areAveragesShown of [false, true]) {
		await page.setViewportSize({ width: PHONE_WIDTH_PX, height: PHONE_HEIGHT_PX });
		if (areAveragesShown) {
			await page.getByRole('button', { name: SHOW_AVERAGES }).click();
		}
		for (const width of PHONE_WIDTHS_PX) {
			await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
			await expect(headers).toHaveCount(areAveragesShown ? 6 : 2);
			await expectNoSidewaysScroll(page);
			await expectTablesToFit(page);
		}
		for (const colorScheme of COLOR_SCHEMES) {
			await page.emulateMedia({ colorScheme });
			await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
			await expectNoViolations(page);
		}
	}
});

test('should keep take-home pay at common salaries in a closed row, with its tables in the page', async ({
	page,
	request
}) => {
	// The figures come with the page as the server sends it, before any script runs. £30,000.00
	// in 2026 to 2027, as the unit test of the table's rows works it by hand
	const served = await request.get('/take-home');
	expect(await served.text()).toContain('£25,122.08');

	await openPage(page, '/take-home');
	const region = page.getByRole('region', { name: 'Take-home pay at common salaries' });
	const row = region.locator('details');
	await expect(row).not.toHaveAttribute('open');
	// The row's name is still a heading, and beside it are the table's lowest and highest salaries
	await expect(region.getByRole('heading', { level: 2 })).toHaveText(
		'Take-home pay at common salaries'
	);
	await expect(region.locator('summary')).toHaveText(
		'Take-home pay at common salaries £20,000 to £100,000'
	);
	// Closed, the row keeps its tables in the page, where none shows: one with the nations side
	// by side, and one for each nation
	await expect(region.locator('table')).toHaveCount(3);
	await expect(region.getByRole('table')).toHaveCount(0);

	await toggleSection(region, 'Take-home pay at common salaries');
	await expect(row).toHaveAttribute('open');
	await expect(region.getByRole('row', { name: /^£30,000/ }).getByRole('cell')).toHaveText([
		'£2,093.44',
		'£25,122.08',
		'£2,096.36',
		'£25,157.11'
	]);
	// A heading row for the nations, one for the columns, and a row for each of eight salaries
	const WIDE_TABLE_ROWS = 10;
	// On a phone each nation has a table of its own, named for it, one under the other: the
	// columns' heading row and the eight salaries
	const NATION_TABLE_ROWS = 9;
	// On a phone the range beside the row's name would wrap under it, so it is left out there
	const range = region.getByText('£20,000 to £100,000');
	await page.setViewportSize(DESKTOP_WINDOW_PX);
	await expect(region.getByRole('row')).toHaveCount(WIDE_TABLE_ROWS);
	await expect(range).toBeVisible();
	for (const width of PHONE_WIDTHS_PX) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
		await expect(range).toBeHidden();
		for (const nation of ['England, Wales and Northern Ireland', 'Scotland']) {
			await expect(region.getByRole('table', { name: nation }).getByRole('row')).toHaveCount(
				NATION_TABLE_ROWS
			);
		}
		await expectNoSidewaysScroll(page);
		await expectTablesToFit(page);
	}

	// The open row shows the tables, so audit it in each theme. The audit of every page covers
	// the row closed
	for (const colorScheme of COLOR_SCHEMES) {
		await page.emulateMedia({ colorScheme });
		await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
		await expectNoViolations(page);
	}
});
