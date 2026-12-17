<script lang="ts">
	import { SEO } from '#lib/components/index.ts';
	import { SITE_NAME } from '#lib/constants.ts';
	import { GUIDES } from '#lib/guides/guides.ts';
	import { websiteStructuredData } from '#lib/structured-data.ts';
	import { listTaxYearLabels, shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';
	import { TOOLS } from '#lib/tools.ts';
</script>

<SEO
	title={`${SITE_NAME} ${shortTaxYearLabel(TAX_YEARS[0])}: take-home pay after tax`}
	description="Free UK salary calculator: see your take-home pay after income tax, National Insurance, pension and student loans, in Scotland or the rest of the UK."
	path="/"
	structuredData={websiteStructuredData()}
/>

<h1>UK take-home pay calculators</h1>
<p class="lead">
	See your salary after tax. Each calculator builds the year payslip by payslip, as a payroll does.
</p>

<div class="home">
	<section aria-labelledby="tools-heading">
		<h2 id="tools-heading">Choose a calculator</h2>
		<ul class="page-links">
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

	<section aria-labelledby="guides-heading">
		<h2 id="guides-heading">Guides</h2>
		<ul class="page-links">
			{#each GUIDES as guide (guide.href)}
				<li>
					<h3><a href={guide.href}>{guide.title}</a></h3>
					<p>{guide.summary}</p>
				</li>
			{/each}
		</ul>
	</section>

	<section class="prose" aria-labelledby="for-heading">
		<h2 id="for-heading">Who it is for</h2>
		<p>
			Employees who are paid through PAYE, on a salary or by the hour, and anyone with two jobs or a
			job and a pension. Use it to check a payslip, to see what a pay rise or a job offer is worth
			after tax, or to find the salary that gives the take-home pay you need.
		</p>
		<p>
			The figures are worked out in your browser from the rates HMRC publishes. The site sends
			nothing you enter anywhere and keeps none of it, there is no account, and it is free. Adverts
			from Google pay for it: the
			<!-- The root layout says why a link to the Privacy page loads a new document -->
			<a href="/privacy" data-sveltekit-reload>Privacy page</a> says what they use.
			<a href="/about">About this calculator</a> gives the sources.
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
			grid-row: 1 / span 4;
			grid-column: 2;
		}
	}
</style>
