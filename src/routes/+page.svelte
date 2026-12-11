<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { SITE_NAME } from '#lib/constants.ts';
	import { websiteStructuredData } from '#lib/structured-data.ts';
	import { listTaxYearLabels, shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';
	import { TOOLS } from '#lib/tools.ts';
</script>

<SEO
	title={`${SITE_NAME} ${shortTaxYearLabel(TAX_YEARS[0])}: take-home pay after tax`}
	description="Work out your take-home pay after income tax and National Insurance in England, Scotland, Wales and Northern Ireland. Free, and it runs in your browser."
	path="/"
	structuredData={websiteStructuredData()}
/>

<h1>UK take-home pay calculators</h1>
<p class="lead">
	Each calculator works out a tax year of payslips as a payroll would make them, with income tax for
	Scotland or for England, Wales and Northern Ireland.
</p>
<p class="lead">
	It shows income tax, National Insurance, student loans, pension and take-home pay, and sets the
	tax the payslips take against the tax owed for the year.
</p>

<div class="home">
	<section aria-labelledby="tools-heading">
		<h2 id="tools-heading">Choose a calculator</h2>
		<ul class="tools">
			{#each TOOLS as tool (tool.href)}
				<li>
					<h3><a href={tool.href}>{tool.title}</a></h3>
					<p>{tool.summary}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="covers" aria-labelledby="covers-heading">
		<h2 id="covers-heading">What it covers</h2>
		<dl>
			<div>
				<dt>Where</dt>
				<dd>Scotland, England, Wales and Northern Ireland</dd>
			</div>
			<div>
				<dt>Tax years</dt>
				<dd>{listTaxYearLabels(TAX_YEARS)}</dd>
			</div>
			<div>
				<dt>How often you are paid</dt>
				<dd>Weekly, two-weekly, four-weekly or monthly</dd>
			</div>
			<div>
				<dt>Deductions</dt>
				<dd>Income tax, National Insurance, student loans and a pension</dd>
			</div>
			<div>
				<dt>Also</dt>
				<dd>Your own tax code, a bonus and overtime</dd>
			</div>
		</dl>
	</section>

	<section class="prose" aria-labelledby="for-heading">
		<h2 id="for-heading">Who it is for</h2>
		<p>
			Employees who are paid through PAYE, on a salary or by the hour, and anyone with two jobs or a
			job and a pension. Use it to check a payslip, to see what a pay rise or a job offer is worth
			after tax, or to find the salary that gives the take-home pay you need.
		</p>
		<p>
			The figures are worked out in your browser from the rates HMRC publishes. Nothing you enter
			leaves your device, there is no account, and the site is free. <a href="/about">
				About this calculator
			</a> gives the sources.
		</p>
	</section>

	<section class="prose" aria-labelledby="not-covered-heading">
		<h2 id="not-covered-heading">What it does not cover</h2>
		<ul>
			<li>Self-employment, dividends, savings interest, rent and benefits in kind.</li>
			<li>Company directors, and National Insurance category letters other than A.</li>
			<li>A tax code that HMRC changes part way through the year.</li>
			<li>What an employer pays: its National Insurance and its pension contributions.</li>
			<li>
				Charges and allowances outside your tax code, such as the High Income Child Benefit Charge.
			</li>
		</ul>
		<p>The figures are estimates to check a payslip against. They are not tax advice.</p>
	</section>
</div>

<style>
	.home {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		gap: var(--space-7);
		margin-top: var(--space-7);
	}

	/* A prose section spaces its own heading */
	:not(.prose) > h2 {
		margin-bottom: var(--space-4);
	}

	.tools {
		list-style: none;
		border-top: var(--edge) solid var(--rule-strong);
	}

	.tools li {
		padding-block: var(--space-5);
		border-bottom: 1px solid var(--rule);
	}

	.tools h3 {
		font-size: var(--text-h2);
	}

	.tools a {
		display: inline-flex;
		align-items: center;
		min-height: var(--target);
	}

	.tools p {
		max-width: var(--measure);
	}

	.covers {
		padding: var(--space-5);
		background: var(--surface);
		border: var(--edge) solid var(--rule-strong);
	}

	dl {
		display: grid;
		gap: var(--space-4);
	}

	dt {
		font-weight: 700;
	}

	/* From 1024px the panel sits beside the other sections, which keep the width a line of prose
	   needs. It comes second in the page, so that a phone shows what the site covers before what
	   it does not */
	@media (min-width: 1024px) {
		.home {
			grid-template-columns: minmax(0, 1fr) 24rem;
			align-items: start;
		}

		.home > section {
			grid-column: 1;
		}

		.home > .covers {
			grid-row: 1 / span 3;
			grid-column: 2;
		}
	}
</style>
