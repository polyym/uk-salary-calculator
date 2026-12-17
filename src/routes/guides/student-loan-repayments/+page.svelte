<script lang="ts">
	import { PayExampleTable } from '#lib/components/guides/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { GUIDES_PATH, STUDENT_LOANS_GUIDE } from '#lib/guides/guides.ts';
	import { studentLoansGuide } from '#lib/guides/student-loans-guide.ts';
	import { formatPence, formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { articleStructuredData } from '#lib/structured-data.ts';
	import {
		employerRatesUrl,
		RATES_LAST_CHECKED_DATE,
		shortTaxYearLabel,
		TAX_YEARS
	} from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const TAX_YEAR = TAX_YEARS[0];
	const { href: PATH, title: HEADING } = STUDENT_LOANS_GUIDE;
	const DESCRIPTION = `Student loan repayment thresholds for ${TAX_YEAR.label} on Plans 1, 2, 4 and 5 and postgraduate loans, how payroll works out each repayment, and how refunds work.`;

	const guide = studentLoansGuide(TAX_YEAR);
</script>

<SEO
	title={`Student loan repayments ${shortTaxYearLabel(TAX_YEAR)}: thresholds for every plan`}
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
	{@const { payslip, twoLoans, bonus, twoJobs, plan5Start, lowestPlan } = figures}
	{@const planRate = formatRateBp(figures.planRateBp)}
	{@const postgraduateRate = formatRateBp(figures.postgraduateRateBp)}
	<article class="prose">
		<p class="lead">
			If you have a student loan and are paid through PAYE, your employer takes each repayment from
			your pay, with income tax and National Insurance. This guide explains how the amount is worked
			out.
		</p>
		<p class="note">
			The figures are for the {TAX_YEAR.label} tax year, on rates last checked against their sources on
			{RATES_LAST_CHECKED_DATE}. This guide explains how the rules work. It is not tax advice.
		</p>

		<h2>Which student loan repayment plan you are on</h2>
		<p>
			Your plan depends on who you applied to, when your course started and what kind of course it
			was, not on where you live now. You cannot choose it.
		</p>
		<ul>
			<li>
				<strong>Plan 1</strong>: Student Finance England or Wales, for a course that started before
				1 September 2012, and every loan from Student Finance Northern Ireland.
			</li>
			<li>
				<strong>Plan 2</strong>: Student Finance England, for an undergraduate course or a PGCE that
				started between 1 September 2012 and 31 July 2023, and Student Finance Wales, for one that
				started on or after 1 September 2012.
			</li>
			<li><strong>Plan 4</strong>: every loan from the Student Awards Agency Scotland.</li>
			<li>
				<strong>Plan 5</strong>: Student Finance England, for an undergraduate course or a PGCE that
				started on or after 1 August 2023.
			</li>
			<li>
				<strong>Postgraduate loan</strong>: a master's or doctoral loan from Student Finance England
				or Wales.
			</li>
		</ul>
		<p>
			Some other loans, such as an Advanced Learner Loan, are on one of these plans too. Your online
			account with the Student Loans Company shows which plan you are on.
		</p>

		<h2>Student loan repayment thresholds for {TAX_YEAR.label}</h2>
		<p>
			You repay {planRate} of your pay above your plan's threshold, or {postgraduateRate} for a postgraduate
			loan. How much you owe makes no difference to the repayment.
		</p>
		<table class="amounts guide-table">
			<caption>Repayment thresholds</caption>
			<thead>
				<tr>
					<th scope="col">Loan</th>
					<th scope="col">A year</th>
					<th scope="col">A month</th>
				</tr>
			</thead>
			<tbody>
				{#each figures.thresholds as threshold (threshold.label)}
					<tr>
						<th scope="row">{threshold.label}</th>
						<td>{formatWholePounds(threshold.yearlyPence)}</td>
						<td>{formatPence(threshold.monthlyPence)}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if plan5Start !== undefined}
			<p>
				Plan 5 repayments began on 6 April {plan5Start.startYear}. On a salary of
				{formatWholePounds(plan5Start.yearlySalaryPence)}, Plan 5 repaid nothing in
				{plan5Start.yearBeforeLabel} and {formatPence(plan5Start.monthlyPence)} a month in
				{plan5Start.firstYearLabel}.
			</p>
		{/if}

		<h2>How a student loan repayment is worked out</h2>
		<p>
			Payroll looks at each payday on its own, never at the year. It takes the pay that National
			Insurance is worked on, before tax, and compares it with the threshold for that pay period: a
			twelfth of the yearly threshold for monthly pay. It takes {planRate} of the pay above the threshold
			and rounds the result down to a whole pound.
		</p>
		<p>
			On {payslip.planLabel} and a salary of {formatWholePounds(payslip.yearlySalaryPence)}, a
			month's pay of {formatPence(payslip.monthlyPayPence)} is
			{formatPence(payslip.aboveThresholdPence)} above the monthly threshold of
			{formatPence(payslip.monthlyThresholdPence)}. {planRate} of that is
			{formatPence(payslip.beforeRoundingPence)}, so the repayment is
			{formatPence(payslip.monthlyRepaymentPence)}.
		</p>
		<PayExampleTable
			caption="{formatWholePounds(payslip.yearlySalaryPence)} a year on {payslip.planLabel}"
			lines={payslip.lines}
		/>

		<h2>If you have more than one student loan</h2>
		<p>
			With loans on more than one of Plans 1, 2, 4 and 5, you still make one repayment of
			{planRate}, worked on the lowest of your plans' thresholds. In {TAX_YEAR.label} the lowest of all
			is {lowestPlan.label}, at {formatWholePounds(lowestPlan.yearlyPence)}. The Student Loans
			Company shares the repayment between your loans.
		</p>
		<p>
			A postgraduate loan is repaid on top of that, from the same payslip. On
			{payslip.planLabel} with a postgraduate loan and a salary of
			{formatWholePounds(twoLoans.yearlySalaryPence)}, each month repays
			{formatPence(twoLoans.planMonthlyPence)} for the plan and
			{formatPence(twoLoans.postgraduateMonthlyPence)} for the postgraduate loan.
		</p>

		<h2>Why a bonus or overtime can trigger a repayment</h2>
		<p>
			Because each payday stands alone, one large payday can take a repayment even when your salary
			is below the yearly threshold. On {payslip.planLabel} and a salary of
			{formatWholePounds(bonus.yearlySalaryPence)}, an ordinary month repays
			{formatPence(bonus.ordinaryMonthPence)}. A bonus of {formatWholePounds(bonus.bonusPence)}
			makes that month repay {formatPence(bonus.bonusMonthPence)}, though the year's pay of
			{formatWholePounds(bonus.yearPayPence)} is still below the yearly threshold of
			{formatWholePounds(bonus.yearlyThresholdPence)}.
		</p>

		<h2>Getting a student loan refund</h2>
		<p>
			If your income for the whole tax year was below the yearly threshold, you can ask the Student
			Loans Company to refund what payroll took. You can ask only once the tax year has ended, and
			the refund does not arrive unless you ask. The Student Loans Company pays the refund to you
			and adds the same amount back to what you owe, where interest is charged on it. Keep your
			payslips and your P60.
		</p>

		<h2>Student loan repayments with two jobs</h2>
		<p>
			Each employer looks only at the pay it gives you. On {payslip.planLabel} with jobs that pay
			{formatWholePounds(twoJobs.firstSalaryPence)} and
			{formatWholePounds(twoJobs.secondSalaryPence)}, the first repays
			{formatPence(twoJobs.firstYearlyPence)} a year and the second
			{formatPence(twoJobs.secondYearlyPence)}. One job that pays
			{formatWholePounds(twoJobs.oneJobSalaryPence)} would repay
			{formatPence(twoJobs.oneJobYearlyPence)}.
		</p>
		<p>
			If you fill in a Self Assessment tax return, HMRC works the repayment out on your total income
			for the year and takes off what your payslips have already repaid.
		</p>

		<h2>When repayments stop</h2>
		<p>
			Repayments stop on their own when your pay falls below the threshold. Your employer cannot
			stop them because you ask: it acts on a notice from HMRC.
		</p>
		<p>
			What is left of a loan is written off in the end: 30 years after the April you were first due
			to repay on Plan 2 or a postgraduate loan, and 40 years after it on Plan 5. On Plans 1 and 4
			it depends on when you took the loan out. GOV.UK lists
			<a
				href="https://www.gov.uk/repaying-your-student-loan/when-your-student-loan-gets-written-off-or-cancelled"
			>
				when each loan is written off
			</a>.
		</p>

		<h2>Work out your own repayments</h2>
		<p>
			The <a href="/take-home">take-home pay calculator</a> works as a student loan repayment
			calculator: open "Student loans" and tick each loan you repay. It shows the repayment on every
			payslip of the year, and says when the year's pay is low enough to ask for a refund. The
			<a href="/two-jobs">two jobs calculator</a> does the same for two jobs.
		</p>

		<h2>Sources</h2>
		<ul>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/repaying-your-student-loan">Repaying your student loan</a>,
				which covers the plans, refunds and when a loan is written off
			</li>
			<li>
				GOV.UK:
				<a href={employerRatesUrl(TAX_YEAR)}>Rates and thresholds for employers {TAX_YEAR.label}</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/guidance/special-rules-for-student-loans">
					Student loan and postgraduate loan repayment guidance for employers
				</a>
			</li>
			<li>
				GOV.UK:
				<a href="https://www.gov.uk/guidance/tell-hmrc-about-a-student-loan-in-your-tax-return">
					Tell HMRC about a student or postgraduate loan in your tax return
				</a>
			</li>
			<li>
				Student Loans Company:
				<a
					href="https://www.gov.uk/government/news/slcs-digital-refund-service-hits-16million-refund-requests"
				>
					SLC’s Digital Refund Service hits 1.6million refund requests
				</a>, which says that a refund is paid to you and added back to the loan
			</li>
		</ul>
		<p><a href={GUIDES_PATH}>All guides</a></p>
	</article>
{:else}
	<p class="failure">{guide.error}</p>
{/if}
