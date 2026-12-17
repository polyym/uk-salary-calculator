import { expect, test } from '@playwright/test';
import {
	jobMessage,
	noSuchDCodeMessage,
	PENSION_OVER_PAY_MESSAGE,
	TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE,
	TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE
} from '#lib/errors.ts';
import { must } from '#lib/testing.ts';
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

test('should show both jobs’ totals and the tax owed, then each job in a closed row', async ({
	page
}) => {
	await openPage(page, '/two-jobs');
	const firstJob = page.getByRole('group', { name: 'Job 1', exact: true });
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await firstJob.getByLabel('Yearly pay').fill('30000');
	await secondJob.getByLabel('Yearly pay').fill('8000');
	// Each job has its own pay frequency, so a change to one leaves the other alone
	await secondJob.getByRole('radio', { name: 'Weekly', exact: true }).check();
	await expect(firstJob.getByRole('radio', { name: 'Monthly', exact: true })).toBeChecked();
	await page.getByRole('button', { name: 'Calculate' }).click();

	await expect(
		page.getByRole('table', { name: 'Both jobs: pay and deductions for the year' })
	).toBeVisible();
	await expect(
		page.getByRole('heading', { name: 'Both jobs: tax owed for the year' })
	).toBeVisible();
	// A pattern meets the text with the markup's line breaks and indents still in it
	await expect(page.getByRole('status')).toHaveText(
		/Take-home pay for both jobs is £[\d,.]+\s+for the year\./
	);

	// Both jobs together are what the page is for, so they come before either job's own results
	const bothJobs = page.getByRole('region', { name: 'Both jobs together', exact: true });
	const firstResults = page.getByRole('region', { name: 'Job 1', exact: true });
	const secondResults = page.getByRole('region', { name: 'Job 2', exact: true });
	const bothJobsBox = must(await bothJobs.boundingBox());
	const firstResultsBox = must(await firstResults.boundingBox());
	expect(bothJobsBox.y + bothJobsBox.height).toBeLessThanOrEqual(firstResultsBox.y);
	expect(firstResultsBox.y).toBeLessThan(must(await secondResults.boundingBox()).y);

	// Each job's results are in a closed row that names its payslip, its year and its tax code.
	// £30,000.00 on monthly pay takes the whole allowance, as the unit test of the common salaries
	// works it by hand. £8,000.00 on weekly pay is £153.85 a week, £8,000.20 over 52 weeks, and BR
	// takes 20% of the pay to date in whole pounds: £30.80 in most weeks and £1,600.00 in the year
	await expect(firstResults.locator('summary')).toHaveText(
		'Full breakdown £2,093.44 a month, £25,122.08 a year, tax code 1257L'
	);
	await expect(secondResults.locator('summary')).toHaveText(
		'Full breakdown £123.05 a week, £6,400.20 a year, tax code BR'
	);
	const firstTable = page.getByRole('table', { name: 'Job 1: pay and deductions by period' });
	const secondTable = page.getByRole('table', { name: 'Job 2: pay and deductions by period' });
	for (const job of [firstResults, secondResults]) {
		await expect(job.locator('details')).not.toHaveAttribute('open');
	}
	await expect(firstTable).toBeHidden();
	await expect(secondTable).toBeHidden();
	// The results with each job's row closed are a new state, so audit it
	await expectNoViolations(page);

	// A click opens one row and the keyboard the other, with the space bar here and Enter in the
	// test of the tax years, whose rows are the same
	await toggleSection(firstResults, 'Full breakdown');
	await expect(firstResults.locator('details')).toHaveAttribute('open');
	await expect(firstTable).toBeVisible();
	await expect(secondTable).toBeHidden();
	await secondResults.locator('summary').focus();
	await page.keyboard.press('Space');
	await expect(secondResults.locator('details')).toHaveAttribute('open');
	await expect(secondTable).toBeVisible();

	// The results are wider than the empty form, so check a phone's widths as well, where no
	// table scrolls sideways in its box
	for (const width of [PHONE_WIDTH_PX, REFLOW_WIDTH_PX]) {
		await page.setViewportSize({ width, height: PHONE_HEIGHT_PX });
		await expectNoSidewaysScroll(page);
		await expectTablesToFit(page);
	}
	// On a phone each job's list shows the year and the job's own payslip, and keeps the averages
	// behind a button. Both jobs together have one yearly column, so no button
	await expect(firstTable.getByRole('columnheader', { name: 'Monthly Payslip' })).toBeVisible();
	await expect(secondTable.getByRole('columnheader', { name: 'Weekly Payslip' })).toBeVisible();
	await expect(secondTable.getByRole('columnheader')).toHaveCount(2);
	await expect(bothJobs.getByRole('button', { name: /other periods/ })).toHaveCount(0);
	await secondResults.getByRole('button', { name: 'Show other periods (averages)' }).click();
	await expect(secondTable.getByRole('columnheader')).toHaveCount(6);
	await expect(firstTable.getByRole('columnheader')).toHaveCount(2);

	// The open rows are a new state with new content, so audit it as well
	await expectNoViolations(page);
});

test('should mark a wrong tax code in the job it is in and move focus to it', async ({ page }) => {
	await openPage(page, '/two-jobs');
	const firstJob = page.getByRole('group', { name: 'Job 1', exact: true });
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await firstJob.getByLabel('Yearly pay').fill('30000');
	await secondJob.getByLabel('Yearly pay').fill('8000');

	// A Scottish code in job 2, with England, Wales or Northern Ireland chosen above both jobs
	await toggleSection(secondJob, 'Tax code');
	const secondCode = secondJob.getByLabel('Tax code');
	await secondCode.fill('S1257L');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(secondCode).toBeFocused();
	await expect(secondCode).toHaveAttribute('aria-invalid', 'true');
	await expect(secondCode).toHaveAccessibleDescription(
		new RegExp(RegExp.escape(TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE))
	);
	// A description is read even from a hidden element, so check that the message shows too
	await expect(secondJob.getByText(TAX_CODE_S_WITHOUT_SCOTLAND_MESSAGE)).toBeVisible();
	await toggleSection(firstJob, 'Tax code');
	const firstCode = firstJob.getByLabel('Tax code');
	await expect(firstCode).toHaveAttribute('aria-invalid', 'false');
	await expect(page.getByRole('table')).toHaveCount(0);
	await expectNoViolations(page);

	// A D code the year lacks in job 1, with job 2's code blank again
	const message = noSuchDCodeMessage(2, false);
	await secondCode.fill('');
	await firstCode.fill('D2');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(firstCode).toBeFocused();
	await expect(firstCode).toHaveAttribute('aria-invalid', 'true');
	await expect(firstCode).toHaveAccessibleDescription(new RegExp(RegExp.escape(message)));
	// Once, under the field, and not again in place of the results
	await expect(page.getByText(message)).toHaveCount(1);
	await expect(firstJob.getByText(message)).toBeVisible();
	await expect(page.getByRole('table')).toHaveCount(0);

	await expectNoViolations(page);
});

test('should show every option in both jobs, and none of a pension', async ({ page }) => {
	await openPage(page, '/two-jobs');
	// The same fields in both jobs at once, so that the audit finds any id the two share
	for (const [index, pay] of ['30000', '20000'].entries()) {
		const job = page.getByRole('group', { name: `Job ${String(index + 1)}`, exact: true });
		await job.getByLabel('Yearly pay').fill(pay);
		await job.getByRole('radio', { name: 'Weekly', exact: true }).check();
		await job.getByLabel('A payday').fill('2026-04-06');
		await toggleSection(job, 'Pension');
		await toggleSection(job, 'Bonus');
		await toggleSection(job, 'Overtime');
		await job.getByRole('radio', { name: 'Employer scheme' }).check();
		await job.getByRole('textbox', { name: 'Percentage' }).fill('5');
		await job.getByRole('textbox', { name: 'Bonus', exact: true }).fill('1000');
		await expect(job.getByRole('combobox', { name: 'Paid with' })).toBeVisible();
		await expect(job.getByRole('checkbox', { name: 'Bonus is pensionable' })).toBeVisible();
		const overtime = job.getByRole('group', { name: 'Overtime', exact: true });
		await overtime.getByRole('radio', { name: 'Hours at a higher rate' }).check();
		await overtime
			.getByRole('group', { name: 'First overtime rate' })
			.getByRole('textbox', { name: 'Hours a month' })
			.fill('10');
		await expect(overtime.getByRole('textbox', { name: 'Hours a week' })).toHaveValue('37.5');
	}
	await expectNoViolations(page);

	// A pension has no workplace pension, bonus or overtime, and shows no NI line
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await secondJob.getByRole('radio', { name: 'Relief at source' }).check();
	const pensionTick = secondJob.getByRole('checkbox', { name: 'This is a pension, not a job' });
	await pensionTick.check();
	await expect(secondJob.getByRole('group', { name: 'Pension', exact: true })).toBeHidden();
	await expect(secondJob.getByRole('textbox', { name: 'Bonus', exact: true })).toBeHidden();
	await expect(secondJob.getByRole('group', { name: 'Overtime', exact: true })).toBeHidden();
	const firstJob = page.getByRole('group', { name: 'Job 1', exact: true });
	await expect(firstJob.getByRole('group', { name: 'Pension', exact: true })).toBeVisible();
	await page.getByRole('button', { name: 'Calculate' }).click();
	// Each job's table is in its row, which starts closed
	for (const job of ['Job 1', 'Job 2']) {
		await toggleSection(page.getByRole('region', { name: job, exact: true }), 'Full breakdown');
	}
	await expect(
		page.getByRole('table', { name: 'Job 2: pay and deductions by period' })
	).toBeVisible();
	await expect(
		page
			.getByRole('table', { name: 'Job 1: pay and deductions by period' })
			.getByRole('rowheader', { name: 'National Insurance' })
	).toBeVisible();
	await expect(
		page
			.getByRole('table', { name: 'Job 2: pay and deductions by period' })
			.getByRole('rowheader', { name: 'National Insurance' })
	).toHaveCount(0);

	await expectNoViolations(page);

	// Clearing the tick brings back each choice and amount as it was left
	await pensionTick.uncheck();
	await expect(secondJob.getByRole('radio', { name: 'Relief at source' })).toBeChecked();
	await expect(secondJob.getByRole('textbox', { name: 'Percentage' })).toHaveValue('5');
	await expect(secondJob.getByRole('textbox', { name: 'Bonus', exact: true })).toHaveValue('1000');
	await expect(secondJob.getByRole('radio', { name: 'Hours at a higher rate' })).toBeChecked();
});

test('should show the notes on National Insurance, loans and Plan 5', async ({ page }) => {
	await openPage(page, '/two-jobs');
	await page.getByLabel('Tax year').selectOption('2025 to 2026');
	await toggleSection(page.locator('form'), 'Student loans');
	await page.getByRole('checkbox', { name: 'Plan 2' }).check();
	await page.getByRole('checkbox', { name: 'Plan 5' }).check();
	// Both jobs take NI, and their earnings for NI come to £50,271.00, past the yearly limit
	await page
		.getByRole('group', { name: 'Job 1', exact: true })
		.getByLabel('Yearly pay')
		.fill('37000');
	await page
		.getByRole('group', { name: 'Job 2', exact: true })
		.getByLabel('Yearly pay')
		.fill('13271');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// The help says much the same, so look for the notes under the totals
	const bothJobs = page.getByRole('region', { name: 'Both jobs together', exact: true });
	await expect(bothJobs.getByText(/You pay National Insurance in both jobs\./)).toBeVisible();
	await expect(bothJobs.getByText(/already\s+taken\./)).toBeVisible();
	// One note in each job's row, as Plan 5 repayments began after this tax year
	for (const job of ['Job 1', 'Job 2']) {
		const results = page.getByRole('region', { name: job, exact: true });
		await toggleSection(results, 'Full breakdown');
		await expect(results.getByText(/Plan 5 repayments began on 6 April 2026, so/)).toBeVisible();
	}

	await expectNoViolations(page);
});

test('should name job 2 in place of the results when its pension is more than its pay', async ({
	page
}) => {
	await openPage(page, '/two-jobs');
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await page
		.getByRole('group', { name: 'Job 1', exact: true })
		.getByLabel('Yearly pay')
		.fill('30000');
	await secondJob.getByLabel('Yearly pay').fill('8000');
	await toggleSection(secondJob, 'Pension');
	await secondJob.getByRole('radio', { name: 'Employer scheme' }).check();
	await secondJob.getByRole('radio', { name: 'A fixed amount' }).check();
	await secondJob.getByRole('textbox', { name: 'Amount' }).fill('5000');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// Every field's alert is on the page while empty, so look for the one with a message
	await expect(page.getByRole('alert').filter({ hasText: /./ })).toHaveText(
		jobMessage(2, PENSION_OVER_PAY_MESSAGE)
	);
	await expect(page.getByRole('table')).toHaveCount(0);

	await expectNoViolations(page);
});

test('should give both jobs Scottish codes from one choice above them', async ({ page }) => {
	await openPage(page, '/two-jobs');
	// One person pays income tax in one place, so the page asks once
	const nation = page.getByRole('group', { name: 'Where you pay income tax' });
	await expect(nation).toHaveCount(1);
	await nation.getByRole('radio', { name: 'Scotland' }).check();
	const firstJob = page.getByRole('group', { name: 'Job 1', exact: true });
	const secondJob = page.getByRole('group', { name: 'Job 2', exact: true });
	await firstJob.getByLabel('Yearly pay').fill('30000');
	await secondJob.getByLabel('Yearly pay').fill('8000');
	await page.getByRole('button', { name: 'Calculate' }).click();

	// Job 1 takes the whole allowance. Its taxable income, £17,430.00, is past the top of the
	// Scottish basic band, £16,956.00, so job 2 starts in the intermediate band and takes SD0
	const firstResults = page.getByRole('region', { name: 'Job 1', exact: true });
	const secondResults = page.getByRole('region', { name: 'Job 2', exact: true });
	await expect(firstResults.locator('summary')).toContainText('tax code S1257L');
	await expect(secondResults.locator('summary')).toContainText('tax code SD0');
	await toggleSection(firstResults, 'Full breakdown');
	await toggleSection(secondResults, 'Full breakdown');
	const firstHeadline = page.getByRole('region', { name: 'Job 1: take-home pay' });
	const secondHeadline = page.getByRole('region', { name: 'Job 2: take-home pay' });
	await expect(firstHeadline).toContainText(
		'Payslips use tax code S1257L, worked out by the page.'
	);
	await expect(secondHeadline).toContainText('Payslips use tax code SD0, worked out by the page.');
	await expect(secondHeadline).toContainText('Income tax is at the rates for Scotland.');
	await expect(
		page
			.getByRole('region', { name: 'Both jobs: tax owed for the year' })
			.getByRole('term')
			.filter({ hasText: 'Tax at 19% on £3,967.00' })
	).toBeVisible();

	// A code with no S in one job disagrees with the choice, and that job's field says so
	await toggleSection(secondJob, 'Tax code');
	const secondCode = secondJob.getByLabel('Tax code');
	await secondCode.fill('BR');
	await page.getByRole('button', { name: 'Calculate' }).click();
	await expect(secondCode).toBeFocused();
	await expect(secondJob.getByText(TAX_CODE_SCOTLAND_WITHOUT_S_MESSAGE)).toBeVisible();
	await secondCode.fill('SBR');
	await page.getByRole('button', { name: 'Calculate' }).click();
	// A new calculation builds the results again, so the rows opened above are closed
	await expect(secondResults.locator('summary')).toContainText('tax code SBR');
	for (const job of [firstResults, secondResults]) {
		await expect(job.locator('details')).not.toHaveAttribute('open');
	}
	await toggleSection(secondResults, 'Full breakdown');
	await expect(secondHeadline).toContainText('Payslips use tax code SBR, the code you entered.');

	await page.setViewportSize({ width: REFLOW_WIDTH_PX, height: PHONE_HEIGHT_PX });
	await expectNoSidewaysScroll(page);
	await expectNoViolations(page);
});
