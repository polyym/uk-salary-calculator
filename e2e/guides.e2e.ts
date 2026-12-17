import { expect, test, type Page } from '@playwright/test';
import { TAKE_HOME_LABEL } from '#lib/calculators/results.ts';
import {
	GUIDES,
	GUIDES_PATH,
	SCOTTISH_INCOME_TAX_GUIDE,
	STUDENT_LOANS_GUIDE,
	TAX_CODES_GUIDE
} from '#lib/guides/guides.ts';
import { scottishIncomeTaxGuide } from '#lib/guides/scottish-income-tax-guide.ts';
import { studentLoansGuide } from '#lib/guides/student-loans-guide.ts';
import { taxCodesGuide } from '#lib/guides/tax-codes-guide.ts';
import { formatPence, formatWholePounds } from '#lib/money.ts';
import { TAX_YEARS } from '#lib/tax-years.ts';
import { must, mustSucceed } from '#lib/testing.ts';
import { openPage } from './open-page.ts';
import { expectTablesToFit, PHONE_HEIGHT_PX, REFLOW_WIDTH_PX } from './reflow.ts';
import { toggleSection } from './sections.ts';

// A guide's figures are worked out by the calculators' own code when the site is built. Each
// test here follows a guide's link to a calculator, enters the guide's example and checks that
// the calculator's page shows the guide's figures

/** Reads a table of a guide as the text of each row's cells, the row's header first. */
async function readRows(page: Page, caption: string): Promise<string[][]> {
	const rows = page.getByRole('table', { name: caption }).locator('tbody tr');
	await expect(rows).not.toHaveCount(0);
	return rows.evaluateAll((shown) =>
		shown.map((row) => Array.from(row.children, (cell) => cell.textContent.trim()))
	);
}

/**
 * Checks a line of the calculator's results table: its yearly figure, which is the table's first
 * column, and its monthly figure, the second, when one is given.
 */
async function expectResultsLine(
	page: Page,
	label: string,
	yearly: string,
	monthly?: string
): Promise<void> {
	const cells = page
		.getByRole('table', { name: 'Pay and deductions by period' })
		.getByRole('row')
		.filter({ has: page.getByRole('rowheader', { name: label, exact: true }) })
		.getByRole('cell');
	// A cell holds its line's name before the amount, for a narrow screen to show
	await expect(cells.nth(0)).toHaveText(`${label} ${yearly}`);
	if (monthly !== undefined) {
		await expect(cells.nth(1)).toHaveText(`${label} ${monthly}`);
	}
}

async function followLinkToTakeHome(page: Page): Promise<void> {
	await page
		.getByRole('main')
		.getByRole('link', { name: 'take-home pay calculator' })
		.first()
		.click();
	await expect(page).toHaveURL('/take-home');
	await page.locator('body.started').waitFor({ state: 'attached' });
}

test('/guides links to each guide by its heading, and each guide links back', async ({ page }) => {
	for (const { href, title } of GUIDES) {
		await openPage(page, GUIDES_PATH);
		await page.getByRole('main').getByRole('link', { name: title, exact: true }).click();
		await expect(page).toHaveURL(href);
		await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible();
		await page.getByRole('main').getByRole('link', { name: 'All guides' }).click();
		await expect(page).toHaveURL(GUIDES_PATH);
	}
});

test('the home page and the help of a calculator link to the guides', async ({ page }) => {
	await openPage(page, '/');
	for (const { href, title } of GUIDES) {
		await expect(page.getByRole('main').getByRole('link', { name: title })).toHaveAttribute(
			'href',
			href
		);
	}
	await openPage(page, '/take-home');
	// The help's topics start closed, so its links are found by their address, not by their role
	const help = page.getByRole('region', { name: 'How the figures are worked out' });
	for (const { href, title } of GUIDES) {
		await expect(help.locator(`a[href="${href}"]`)).toHaveText(title);
	}
});

for (const { href } of GUIDES) {
	test(`${href} fits its tables on the narrowest phone`, async ({ page }) => {
		await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
		await openPage(page, href);
		await expectTablesToFit(page);
	});
}

// The unit tests check each figure, and not which figure a sentence prints. A few sentences of
// each guide are read here with the figure that belongs in them
test('each guide’s sentences print the figures worked out for them', async ({ page }) => {
	// The guides are for the newest year, which TAX_YEARS lists first
	const taxYear = TAX_YEARS[0];
	const main = page.getByRole('main');

	const { kCode, emergency } = mustSucceed(taxCodesGuide(taxYear));
	await openPage(page, TAX_CODES_GUIDE.href);
	await expect(main).toContainText(
		`Income tax for the year is ${formatPence(kCode.yearTaxPence)}, against`
	);
	await expect(main).toContainText(`which is ${formatPence(emergency.extraPence)} more.`);

	const scottish = mustSucceed(scottishIncomeTaxGuide(taxYear));
	await openPage(page, SCOTTISH_INCOME_TAX_GUIDE.href);
	await expect(main).toContainText(
		`Up to ${formatWholePounds(must(scottish.breakEven).salaryPence)} a Scottish taxpayer`
	);
	await expect(main).toContainText(
		`none is left at ${formatWholePounds(scottish.allowanceGoneAtPence)}.`
	);

	const { bonus } = mustSucceed(studentLoansGuide(taxYear));
	await openPage(page, STUDENT_LOANS_GUIDE.href);
	await expect(main).toContainText(
		`makes that month repay ${formatPence(bonus.bonusMonthPence)}, though`
	);
});

test('the tax codes guide shows the take-home calculator’s figures for its example', async ({
	page
}) => {
	await openPage(page, TAX_CODES_GUIDE.href);
	const lines = await readRows(page, '£30,000 a year on 1257L');
	expect(lines.map(([label]) => label)).toContain(TAKE_HOME_LABEL);

	await followLinkToTakeHome(page);
	await page.getByLabel('Yearly salary').fill('30000');
	await page.getByRole('button', { name: 'Calculate' }).click();
	for (const [label, monthly, yearly] of lines) {
		await expectResultsLine(page, label, yearly, monthly);
	}
});

test('the Scottish income tax guide shows the take-home calculator’s figure for Scotland', async ({
	page
}) => {
	await openPage(page, SCOTTISH_INCOME_TAX_GUIDE.href);
	const rows = await readRows(page, 'Take-home pay for the year');
	const scottishTakeHome = rows.find(([salary]) => salary === '£60,000')?.[1];
	expect(scottishTakeHome).toMatch(/^£[\d,]+\.\d{2}$/);

	await followLinkToTakeHome(page);
	await page.getByLabel('Yearly salary').fill('60000');
	await page.getByRole('radio', { name: 'Scotland' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expectResultsLine(page, TAKE_HOME_LABEL, scottishTakeHome ?? '');
});

test('the student loans guide shows the take-home calculator’s figures for its example', async ({
	page
}) => {
	await openPage(page, STUDENT_LOANS_GUIDE.href);
	const lines = await readRows(page, '£36,000 a year on Plan 2');
	expect(lines.map(([label]) => label)).toContain('Student loan');

	await followLinkToTakeHome(page);
	await page.getByLabel('Yearly salary').fill('36000');
	await toggleSection(page.locator('form'), 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('button', { name: 'Calculate' }).click();
	for (const [label, monthly, yearly] of lines) {
		await expectResultsLine(page, label, yearly, monthly);
	}
});
