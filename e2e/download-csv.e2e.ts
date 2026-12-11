import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { PAYSLIPS_CSV_COLUMNS } from '#lib/calculators/payslips-csv.ts';
import { PENCE_PER_POUND } from '#lib/constants.ts';
import { formatPence } from '#lib/money.ts';
import { must } from '#lib/testing.ts';
import { expectNoViolations } from './audit.ts';
import { openPage } from './open-page.ts';
import {
	expectNoSidewaysScroll,
	expectTablesToFit,
	PHONE_HEIGHT_PX,
	REFLOW_WIDTH_PX
} from './reflow.ts';

// Each calculator's file, saved by its button and read back: its name, its header row, a row for
// each payday, and take-home pay that adds up to the year's on the page. The unit tests beside
// src/lib/calculators/payslips-csv.ts check the file's form and every column

// The first code past ASCII, which a file with a byte order mark would start beyond
const ASCII_END = 0x80;

// What a finger needs (WCAG 2.2 success criterion 2.5.5)
const TOUCH_TARGET_PX = 44;

interface SavedCsv {
	readonly fileName: string;
	/** The address in the browser's memory that the file was saved from */
	readonly address: string;
	/** The header row, then a row for each payday */
	readonly rows: readonly string[][];
}

/** Presses Download as CSV on a page that shows results, and reads the file the browser saves. */
async function saveCsv(page: Page): Promise<SavedCsv> {
	const button = page.getByRole('button', { name: 'Download as CSV' });
	const saving = page.waitForEvent('download');
	await button.click();
	const download = await saving;
	// The press saves the file and leaves the page as it was: focus still on the button, and no
	// link to the file
	await expect(button).toBeFocused();
	await expect(page.locator('a[download]')).toHaveCount(0);
	const bytes = await readFile(await download.path());
	// ASCII alone, so no byte order mark comes before the first column's name
	expect(bytes.filter((byte) => byte >= ASCII_END)).toHaveLength(0);
	const text = bytes.toString('ascii');
	expect(text.endsWith('\r\n')).toBe(true);
	const rows = text
		.split('\r\n')
		.slice(0, -1)
		.map((row) => row.split(','));
	expect(rows[0]).toEqual(PAYSLIPS_CSV_COLUMNS.map(({ name }) => name));
	return {
		fileName: download.suggestedFilename(),
		address: download.url(),
		// No file here has a field in quotes
		rows
	};
}

/**
 * Adds up the file's take-home pay and writes the sum as the page does.
 * @param paydayRows - The rows to add up; every payday's when left out
 */
function takeHomeTotal(csv: SavedCsv, paydayRows = csv.rows.slice(1)): string {
	const index = csv.rows[0].indexOf('take_home_pay');
	let pence = 0;
	for (const row of paydayRows) {
		pence += Math.round(Number(row[index]) * PENCE_PER_POUND);
	}
	return formatPence(pence);
}

test('should save a row for each payday of a salary, the extra payday included', async ({
	page
}) => {
	await openPage(page, '/take-home');
	await expect(page.getByRole('button', { name: 'Download as CSV' })).toHaveCount(0);
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	// Weekly paydays from Monday 6 April 2026 reach a 53rd
	await page.getByLabel('A payday').fill('2026-04-06');
	await page.getByRole('button', { name: 'Calculate' }).click();

	const button = page.getByRole('button', { name: 'Download as CSV' });
	await expect(button).toHaveAccessibleDescription(
		'The file is made in your browser and sent nowhere.'
	);
	const box = must(await button.boundingBox());
	expect(box.height).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
	const csv = await saveCsv(page);
	expect(csv.fileName).toBe('take-home-pay-2026-to-2027.csv');
	expect(csv.rows).toHaveLength(1 + 53);
	expect(csv.rows.at(-1)?.slice(0, 6)).toEqual(['2026-27', '1', 'weekly', '53', '53', '1257L']);
	// In the part that folds open under the button, which is closed here
	await expect(page.getByText('One row for each payday of the tax year,')).toBeAttached();
	await expect(page.getByRole('status')).toContainText(`${takeHomeTotal(csv)} for the year.`);
	// The page lets go of the file's bytes a moment after the save, so the address stops working
	await expect
		.poll(() =>
			page.evaluate(
				(address) =>
					fetch(address)
						.then(() => true)
						.catch(() => false),
				csv.address
			)
		)
		.toBe(false);
});

test('should save a row for each payday of an hourly rate', async ({ page }) => {
	await openPage(page, '/hourly');
	await page.getByLabel('Hourly rate').fill('18');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await page.getByRole('button', { name: 'Calculate' }).click();

	const csv = await saveCsv(page);
	expect(csv.fileName).toBe('hourly-pay-2026-to-2027.csv');
	expect(csv.rows).toHaveLength(1 + 12);
	expect(csv.rows.at(-1)?.slice(0, 5)).toEqual(['2026-27', '1', 'monthly', '12', '12']);
	await expect(page.getByRole('status')).toContainText(`${takeHomeTotal(csv)} for the year.`);
});

test('should save a row for each payday of the salary a target needs', async ({ page }) => {
	await openPage(page, '/required-salary');
	await page.getByLabel('Monthly take-home you want').fill('2500');
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await page.getByRole('button', { name: 'Calculate' }).click();

	const csv = await saveCsv(page);
	expect(csv.fileName).toBe('required-salary-2026-to-2027.csv');
	expect(csv.rows).toHaveLength(1 + 12);
	expect(csv.rows.at(-1)?.slice(0, 5)).toEqual(['2026-27', '1', 'monthly', '12', '12']);
	await expect(
		page.getByText(`Take-home pay for the year is ${takeHomeTotal(csv)},`)
	).toBeVisible();
});

test('should save both jobs in one file, a row for each payday of each', async ({ page }) => {
	await openPage(page, '/two-jobs');
	const firstJob = page.getByRole('group', { name: 'Job 1', exact: true });
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await firstJob.getByLabel('Yearly pay').fill('30000');
	await secondJob.getByLabel('Yearly pay').fill('8000');
	await secondJob.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await page.getByLabel('Tax year').selectOption('2026 to 2027');
	await page.getByRole('button', { name: 'Calculate' }).click();

	const csv = await saveCsv(page);
	expect(csv.fileName).toBe('two-jobs-2026-to-2027.csv');
	expect(csv.rows).toHaveLength(1 + 12 + 52);
	expect(csv.rows[12].slice(0, 5)).toEqual(['2026-27', '1', 'monthly', '12', '12']);
	expect(csv.rows[13].slice(0, 5)).toEqual(['2026-27', '2', 'weekly', '1', '1']);
	await expect(page.getByRole('status')).toContainText(
		`Take-home pay for both jobs is ${takeHomeTotal(csv)}`
	);
});

test('should save both tax years in one file, a row for each payday of each', async ({ page }) => {
	await openPage(page, '/year-comparison');
	await page.getByLabel('Yearly salary').fill('35000');
	await page.getByLabel('First tax year').selectOption('2025 to 2026');
	await page.getByLabel('Second tax year').selectOption('2026 to 2027');
	await page
		.getByRole('group', { name: 'Where you pay income tax' })
		.getByRole('radio', { name: 'Scotland' })
		.check();
	await page.getByRole('button', { name: 'Calculate' }).click();

	const csv = await saveCsv(page);
	expect(csv.fileName).toBe('tax-year-comparison-2025-to-2026-and-2026-to-2027.csv');
	expect(csv.rows.at(-1)?.slice(0, 5)).toEqual(['2026-27', '1', 'monthly', '12', '12']);
	// In the part that folds open under the button, which is closed here
	await expect(page.getByText('One row for each payday of each tax year,')).toBeAttached();
	const status = page.getByRole('status');
	for (const year of [
		{ inFile: '2025-26', onPage: '2025 to 2026' },
		{ inFile: '2026-27', onPage: '2026 to 2027' }
	]) {
		const yearRows = csv.rows.filter(([taxYear]) => taxYear === year.inFile);
		expect(yearRows).toHaveLength(12);
		await expect(status).toContainText(`${takeHomeTotal(csv, yearRows)} in ${year.onPage}`);
	}
});

test('should say under the button what the file contains, column for column', async ({ page }) => {
	await openPage(page, '/two-jobs');
	await page
		.getByRole('group', { name: 'Job 1', exact: true })
		.getByLabel('Yearly pay')
		.fill('30000');
	await page
		.getByRole('group', { name: 'Job 2', exact: true })
		.getByLabel('Yearly pay')
		.fill('8000');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// Closed until it is asked for
	const columns = page.getByRole('table', { name: "The columns, in the file's order" });
	await expect(columns).toBeHidden();
	const opener = page.locator('summary').filter({ hasText: 'What the file contains' });
	expect(must(await opener.boundingBox()).height).toBeGreaterThanOrEqual(TOUCH_TARGET_PX);
	await opener.click();
	await expect(page.getByText('One row for each payday of each job,')).toBeVisible();

	// The table names the columns of the file the button saves, in the file's order
	const csv = await saveCsv(page);
	await expect(columns.getByRole('columnheader')).toHaveText(['Column', 'Type', 'What it holds']);
	await expect(columns.getByRole('rowheader')).toHaveText([...csv.rows[0]]);
	const jobRow = columns
		.getByRole('row')
		.filter({ has: page.getByRole('rowheader', { name: 'job', exact: true }) });
	await expect(jobRow.getByRole('cell')).toHaveText([
		'Whole number',
		'1 or 2 on Two jobs, as the page numbers them. Always 1 on the other calculators.'
	]);
	// Text from the file is set as code, without the backticks that mark it in the definitions
	await expect(columns.locator('td code').first()).toHaveText('2026-27');
	await expect(columns).not.toContainText('`');

	await expectNoViolations(page);
	await expectNoSidewaysScroll(page);
	await expectTablesToFit(page);
	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
	await expectTablesToFit(page);
});
