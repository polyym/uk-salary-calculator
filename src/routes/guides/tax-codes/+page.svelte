<script lang="ts">
	import { PayExampleTable } from '#lib/components/guides/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { OVERRIDING_LIMIT_BP } from '#lib/constants.ts';
	import { GUIDES_PATH, TAX_CODES_GUIDE } from '#lib/guides/guides.ts';
	import { taxCodesGuide } from '#lib/guides/tax-codes-guide.ts';
	import { formatPence, formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { taxCodeFromAllowance } from '#lib/payroll/tax-code.ts';
	import { articleStructuredData } from '#lib/structured-data.ts';
	import { employerRatesUrl, RATES_LAST_CHECKED_DATE, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const TAX_YEAR = TAX_YEARS[0];
	const { href: PATH, title: HEADING } = TAX_CODES_GUIDE;
	// The code for the year's full personal allowance, which the title and the description name
	const STANDARD_CODE = taxCodeFromAllowance(
		TAX_YEAR.personalAllowancePence,
		TAX_YEAR,
		false
	).label;
	const DESCRIPTION = `What the number and letters in a UK tax code mean, from ${STANDARD_CODE} to BR, D0, 0T and K codes, what an emergency code does to your pay, and how to check yours.`;
	const LIST_FORMAT = new Intl.ListFormat('en-GB');

	const guide = taxCodesGuide(TAX_YEAR);
</script>

<SEO
	title={`${HEADING}: ${STANDARD_CODE}, BR, 0T and emergency codes`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={articleStructuredData({
		headline: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>

{#if guide.success}
	{@const figures = guide.data}
	{@const { standardCode, standard, noAllowance, kCode, emergency, secondJob, taper } = figures}
	<article class="prose">
		<p class="lead">
			Your tax code tells your employer how much of your pay is free of income tax. This guide
			explains the number, the letters and what to do when a code looks wrong.
		</p>
		<p class="note">
			The figures are for the {TAX_YEAR.label} tax year, on rates last checked against their sources on
			{RATES_LAST_CHECKED_DATE}. This guide explains how the rules work. It is not tax advice.
		</p>

		<h2>What a tax code is</h2>
		<p>
			HMRC gives your employer or pension provider a tax code for each job or pension you have, and
			they use it to work out the income tax on every payslip. You can find yours on a payslip, in
			the HMRC app, in your personal tax account, or on a Tax Code Notice letter if HMRC sent one.
			Most people with one job or pension have {standardCode}.
		</p>

		<h2>What the number in a tax code means</h2>
		<p>
			The number is the income you can have free of tax in the year, with its last digit dropped.
			Multiply it by 10: {standardCode} stands for
			{formatWholePounds(figures.personalAllowancePence)}, the standard personal allowance.
		</p>
		<p>
			HMRC starts from that allowance and takes off anything it collects tax on through your code,
			such as a company benefit. A lower number means part of your allowance is already used.
		</p>
		<p>
			Payroll spreads the tax-free amount over the year. On {standardCode},
			{formatPence(figures.monthlyFreePayPence)} of each month's pay is free of tax, or
			{formatPence(figures.weeklyFreePayPence)} of each week's. Payroll's tables round the amount up a
			little: a year of monthly pay on {standardCode} has
			{formatPence(figures.yearlyFreePayPence)} free of tax, not
			{formatWholePounds(figures.personalAllowancePence)}.
		</p>
		<PayExampleTable
			caption="{formatWholePounds(standard.yearlySalaryPence)} a year on {standardCode}"
			lines={standard.lines}
		/>

		<h2>What the letters in a tax code mean</h2>
		<ul>
			<li><strong>L</strong>: you get the standard personal allowance.</li>
			<li>
				<strong>M</strong>: your husband, wife or civil partner has transferred 10% of their
				allowance to you through Marriage Allowance.
			</li>
			<li><strong>N</strong>: you have transferred 10% of your allowance to your partner.</li>
			<li>
				<strong>T</strong>: the code includes other calculations. A code for an allowance cut back
				above {formatWholePounds(taper.thresholdPence)} usually ends in T.
			</li>
			<li>
				<strong>0T</strong>: no allowance, because it is used up or a new employer lacks your
				details. Pay is still taxed band by band.
			</li>
			{#each figures.flatRateCodes as { label, rateBp } (label)}
				<li>
					<strong>{label}</strong>: all pay from this job or pension is taxed at
					{formatRateBp(rateBp)}.
				</li>
			{/each}
			<li><strong>NT</strong>: no tax is taken from this income.</li>
			<li>
				<strong>S</strong> or <strong>C</strong> at the start: your pay is taxed at the rates for
				Scotland or for Wales. The standard Scottish code is {figures.scottishStandardCode}.
			</li>
		</ul>
		<p>
			L, M, N and T do not change the sums on a payslip. Only the number does. BR and 0T both give
			no allowance, but they are not the same. On {formatWholePounds(noAllowance.yearlySalaryPence)} a
			year, BR takes {formatPence(noAllowance.basicRateYearTaxPence)} and 0T takes
			{formatPence(noAllowance.zeroAllowanceYearTaxPence)}, where {standardCode} takes
			{formatPence(noAllowance.standardYearTaxPence)}.
		</p>

		<h2>What a K code means</h2>
		<p>
			A K at the start means that the income HMRC needs to tax through your pay is more than your
			allowance. That income can be a company car, the State Pension or tax owed from an earlier
			year. The number, times 10, is added to your pay before tax is worked out, and payroll rounds
			it up as it does the tax-free amount.
		</p>
		<p>
			On {kCode.code} and a salary of {formatWholePounds(kCode.yearlySalaryPence)}, a year of
			monthly pay has {formatPence(kCode.addedPence)} added. Tax is charged on all
			{formatPence(kCode.yearlySalaryPence + kCode.addedPence)}, with nothing free of tax. Income
			tax for the year is {formatPence(kCode.yearTaxPence)}, against
			{formatPence(kCode.standardYearTaxPence)} on {standardCode}. Whatever the code, tax on one
			payday is never more than {formatRateBp(OVERRIDING_LIMIT_BP)} of that payday's pay.
		</p>

		<h2>Emergency tax codes: W1, M1 and X</h2>
		<p>
			{standardCode} followed by W1, M1 or X is an emergency code. {standardCode} alone is not. A normal
			code is cumulative: each payday, payroll works out the tax due on your pay so far in the tax year
			and takes off what you have already paid. An emergency code taxes each payday alone, as if you were
			paid that amount all year.
		</p>
		<p>
			It usually appears when a new employer does not have your pay and tax from earlier in the
			year. A P45 from your last job helps, and HMRC normally sends a new code.
		</p>
		<p>
			On steady pay from the start of the tax year it changes little: on
			{formatWholePounds(standard.yearlySalaryPence)} the year's tax is
			{formatPence(emergency.steadyYearTaxPence)} on {emergency.code} and
			{formatPence(standard.yearTaxPence)} on {standardCode}. It matters when pay is uneven. Take a
			salary of {formatWholePounds(emergency.yearlySalaryPence)} with a bonus of
			{formatWholePounds(emergency.bonusPence)} in one month. On {standardCode} the year's tax is
			{formatPence(emergency.cumulativeYearTaxPence)}. On {emergency.code} it is
			{formatPence(emergency.yearTaxPence)}, which is {formatPence(emergency.extraPence)} more. When HMRC
			replaces the emergency code with a cumulative one, later payslips give that tax back. If it does
			not, HMRC checks after the tax year ends.
		</p>

		<h2>Tax codes for a second job: BR, D0 and D1</h2>
		<p>
			You get one personal allowance a year, however many jobs or pensions you have. It usually goes
			to the job that pays most, and the other job gets a code that taxes all of its pay at one
			rate: {LIST_FORMAT.format(
				figures.flatRateCodes.map(({ label, rateBp }) => `${label} at ${formatRateBp(rateBp)}`)
			)}.
		</p>
		<p>
			Take a second job that pays {formatWholePounds(secondJob.secondSalaryPence)} a year. Beside a main
			job of {formatWholePounds(secondJob.basicRate.mainSalaryPence)} it is on
			{secondJob.basicRate.code} and pays {formatPence(secondJob.basicRate.yearTaxPence)} of tax. Beside
			a main job of {formatWholePounds(secondJob.higherRate.mainSalaryPence)} it is on
			{secondJob.higherRate.code} and pays {formatPence(secondJob.higherRate.yearTaxPence)}.
		</p>
		<p>
			A one-rate code is not always exact. Beside a main job of
			{formatWholePounds(secondJob.nearHigherRate.mainSalaryPence)} the second job is still on
			{secondJob.nearHigherRate.code}, but part of its pay belongs in the next band. The payslips
			take {formatPence(secondJob.nearHigherRate.underpaidPence)} too little, and HMRC collects it later.
			If your main job pays less than your allowance, you can ask HMRC to split the allowance between
			your jobs.
		</p>

		<h2>Tax codes when you earn over {formatWholePounds(taper.thresholdPence)}</h2>
		<p>
			The personal allowance falls by £1 for every £2 of adjusted net income above
			{formatWholePounds(taper.thresholdPence)}, and none is left at
			{formatWholePounds(taper.goneAtPence)}. A smaller allowance gives a smaller number.
		</p>
		<table class="amounts guide-table">
			<caption>The allowance and the code as income rises</caption>
			<thead>
				<tr>
					<th scope="col">Income</th>
					<th scope="col">Allowance</th>
					<th scope="col">Tax code</th>
				</tr>
			</thead>
			<tbody>
				{#each taper.rows as row (row.incomePence)}
					<tr>
						<th scope="row">{formatWholePounds(row.incomePence)}</th>
						<td>{formatWholePounds(row.allowancePence)}</td>
						<td>{row.code}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		<p>
			Adjusted net income is your taxable income less some reliefs, pension contributions among
			them, so paying into a pension can bring some of the allowance back.
		</p>

		<h2>How to check your tax code</h2>
		<ul>
			<li>
				Compare the code on your payslip with the one HMRC holds, in the HMRC app or in its
				<a href="https://www.gov.uk/check-income-tax-current-year">
					Check your Income Tax for the current year
				</a> service. If the two differ, speak to your employer.
			</li>
			<li>
				If HMRC's code looks wrong, it usually has wrong or missing details. Update your jobs,
				pensions, income and benefits in the same service. HMRC then sends you and your employer a
				new code.
			</li>
			<li>If you have just started a job, HMRC asks you to wait 35 days before you contact it.</li>
			<li>
				If you have paid too much tax, HMRC asks your employer to refund it through your pay. If too
				little, it usually changes your code to collect the rest.
			</li>
		</ul>

		<h2>Try a code in the calculators</h2>
		<p>
			The <a href="/take-home">take-home pay calculator</a> takes any code in its tax code field and
			shows every payslip of the year on it. The <a href="/two-jobs">two jobs calculator</a> works out
			the codes for two jobs, or for a job and a pension. Neither can tell you whether your own code is
			right: only HMRC knows what it holds.
		</p>

		<h2>Sources</h2>
		<ul>
			<li>GOV.UK: <a href="https://www.gov.uk/tax-codes">Tax codes</a></li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/employee-tax-codes">Understanding your employees' tax codes</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/guidance/how-tax-works-if-you-have-more-than-one-job">
					How tax works if you have more than one job
				</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/income-tax-rates">Income Tax rates and Personal Allowances</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/guidance/adjusted-net-income">
					Personal Allowances: adjusted net income
				</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/guidance/check-if-the-tax-on-your-payslip-is-correct">
					Check if the tax on your payslip is correct
				</a>
			</li>
			<li>
				GOV.UK:
				<a href={employerRatesUrl(TAX_YEAR)}>Rates and thresholds for employers {TAX_YEAR.label}</a>
			</li>
			<li>
				HMRC's PAYE Manual:
				<a href="https://www.gov.uk/hmrc-internal-manuals/paye-manual/paye11045">
					PAYE11045, Coding: codes: how they are used and calculated: rules for deciding code suffix
				</a>, which covers the letter T
			</li>
			<li>
				HMRC: Specification for PAYE Tax Table Routines, version 24.0, which sets how payroll rounds
				the tax-free amount and limits the tax on one payday
			</li>
		</ul>
		<p><a href={GUIDES_PATH}>All guides</a></p>
	</article>
{:else}
	<p class="failure">{guide.error}</p>
{/if}
