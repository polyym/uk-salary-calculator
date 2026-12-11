<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { REPOSITORY_URL, SITE_NAME } from '#lib/constants.ts';
	import {
		employerRatesUrl,
		listTaxYearLabels,
		RATES_FIRST_CHECKED_DATE,
		RATES_LAST_CHECKED_DATE,
		TAX_YEARS
	} from '#lib/tax-years.ts';
	import { TOOLS } from '#lib/tools.ts';
</script>

<SEO
	title="About: {SITE_NAME}"
	description="What this calculator is, where its tax rates come from, what it covers and what it leaves out, and how to ask a question or report a fault."
	path="/about"
/>

<h1>About this calculator</h1>

<div class="prose">
	<p>
		{SITE_NAME} is a set of {TOOLS.length} free calculators for pay from a job in the UK. They work out
		income tax, National Insurance, student loan repayments, pension contributions and take-home pay,
		for Scotland and for England, Wales and Northern Ireland. It is made by polyym.
	</p>

	<h2>How the figures are worked out</h2>
	<p>
		Each calculator builds every payslip of the tax year in the way a payroll does, and adds them
		up. It then works out the income tax owed on the year's pay as a whole and sets it against what
		the payslips took, so you can see when a tax code takes too much or too little. Under the
		results, Download as CSV saves those payslips as a file for a spreadsheet or a data tool. "What
		the file contains", under the button, lists its columns.
	</p>
	<p>The rules and the rates come from these sources:</p>
	<ul>
		<li>
			Income tax on each payslip: HMRC's Specification for PAYE Tax Table Routines, version 24.0,
			with the bands it gives for Scotland and for the rest of the UK.
		</li>
		<li>
			Rates and thresholds: GOV.UK's
			<!-- The newest year's page; TAX_YEARS lists the newest year first -->
			<a href={employerRatesUrl(TAX_YEARS[0])}>Rates and thresholds for employers</a>
			for each tax year, and its
			<a
				href="https://www.gov.uk/government/publications/rates-and-allowances-income-tax/income-tax-rates-and-allowances-current-and-past"
			>
				Income Tax rates and allowances for current and previous tax years
			</a>.
		</li>
		<li>
			Scottish income tax: the Scottish Rate Resolution that the Scottish Parliament agrees for each
			year, with GOV.UK's rates and thresholds for employers for that year.
		</li>
		<li>National Insurance: HMRC's National Insurance guidance for software developers.</li>
		<li>
			Student loans: HMRC's guidance for employers on the collection of student loans for each year,
			and for the earlier years the Student Loans Company's previous annual repayment thresholds.
		</li>
		<li>
			Pensions: the Pensions Regulator's automatic enrolment earnings thresholds and the Pensions
			Act 2008.
		</li>
	</ul>
	<p>
		The rates were checked against these sources between {RATES_FIRST_CHECKED_DATE} and
		{RATES_LAST_CHECKED_DATE}.
	</p>

	<h2>What it covers</h2>
	<p>
		The tax years {listTaxYearLabels(TAX_YEARS)}. Pay that is weekly, two-weekly, four-weekly or
		monthly. A tax code of your own or one the page works out, student loans on any plan, a
		workplace or personal pension, a bonus and overtime.
	</p>

	<h2>What it leaves out</h2>
	<p>
		It covers pay from a job or a pension paid through PAYE, for an employee on National Insurance
		category letter A. It does not cover self-employment, dividends, savings interest, company
		directors, a tax code that changes part way through the year, or what an employer pays. The
		section "How the figures are worked out" on each calculator gives that page's own rules and
		limits.
	</p>

	<h2>Estimates, not advice</h2>
	<p>
		The figures are estimates. A real payslip can differ, since an employer or HMRC may hold details
		this site does not ask for. Nothing here is tax or financial advice. For a decision that
		matters, check with HMRC or a qualified adviser.
	</p>

	<h2>Source code</h2>
	<p>
		The source code is public on GitHub at
		<a href={REPOSITORY_URL}>polyym/uk-salary-calculator</a>. The calculations have tests beside
		them, which give the source of each figure they expect.
	</p>

	<h2>Contact</h2>
	<p>
		To ask about the site, or if a figure looks wrong or a page does not work, please
		<a href="{REPOSITORY_URL}/issues">open an issue on GitHub</a>. For a fault, say what you
		entered, what the page showed and what you expected, so that the fault can be found. An issue is
		public, and GitHub asks for an account to open one.
	</p>
</div>
