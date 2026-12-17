<script lang="ts">
	import type { TwoJobsInput } from '#lib/calculators/two-jobs.ts';
	import { calculateTwoJobs } from '#lib/calculators/two-jobs.ts';
	import { grossPayShares } from '#lib/calculators/pay-shares.ts';
	import {
		DownloadCsv,
		PayResults,
		PayShares,
		ResultsTable,
		YearResults
	} from '#lib/components/calculator/index.ts';
	import { TwoJobsForm, TwoJobsHelp } from '#lib/components/two-jobs/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { formatPence } from '#lib/money.ts';
	import { resultsSummary } from '#lib/option-summaries.ts';
	import { createCalculation } from '#lib/stores/calculation.svelte.ts';
	import { calculatorStructuredData } from '#lib/structured-data.ts';
	import { shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const NEWEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS[0]);
	const PATH = '/two-jobs';
	const HEADING = 'Two jobs tax calculator';
	const DESCRIPTION =
		'See the income tax and National Insurance on two jobs, or a job and a pension, how BR and D codes work on a second job, and your combined take-home pay.';

	// The year and the nation in the form's fields, which can differ from those last calculated
	let pickedTaxYear = $state(TAX_YEARS[0]);
	let pickedIsScottish = $state(false);
	const calculation = createCalculation<TwoJobsInput>();
	const twoJobsResult = $derived(
		calculation.input === undefined ? undefined : calculateTwoJobs(calculation.input)
	);
	let resultsArea: HTMLElement;
</script>

<SEO
	title={`Two jobs tax calculator UK ${NEWEST_TAX_YEAR}: second job tax`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={calculatorStructuredData({
		name: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>
<p class="lead">See how a second job, or a job and a pension, is taxed.</p>

<div class="calculator">
	<TwoJobsForm
		bind:taxYear={pickedTaxYear}
		bind:isScottish={pickedIsScottish}
		onCalculate={(input?: TwoJobsInput) => {
			void calculation.show(input, resultsArea);
		}}
	/>

	<div>
		<div class="results" bind:this={resultsArea}>
			<!-- The summary and the message are here from the first render: a live region added
			     together with its text is often not read out. The summary is for a screen reader
			     alone, as the headline panel shows the same figure -->
			<p class="visually-hidden" role="status">
				{#if twoJobsResult?.success}
					Take-home pay for both jobs is {formatPence(
						twoJobsResult.data.combinedYear.takeHomePence
					)}
					for the year.
				{/if}
			</p>
			<!-- In place of the results, since one job's message stops both jobs' figures -->
			<p class="failure" role="alert">
				{twoJobsResult?.success === false ? twoJobsResult.error : ''}
			</p>

			{#if calculation.input !== undefined && twoJobsResult?.success}
				{@const { taxYear, jobs, isScottish } = calculation.input}
				{@const { combinedYear, combinedTable, summary } = twoJobsResult.data}
				<section class="summary-panel" aria-labelledby="total-heading">
					<h2 id="total-heading">Take-home pay from both jobs</h2>
					<div class="summary-figures">
						<p class="figure-main">
							<strong>{formatPence(combinedYear.takeHomePence)}</strong>
							<span class="per">a year</span>
						</p>
					</div>
					<p class="summary-line">
						{formatPence(twoJobsResult.data.jobs[0].year.takeHomePence)} from job 1 and
						{formatPence(twoJobsResult.data.jobs[1].year.takeHomePence)} from job 2, in the
						{taxYear.label} tax year.
					</p>
				</section>
				<section class="result-group" aria-labelledby="both-jobs-heading">
					<h2 id="both-jobs-heading">Both jobs together</h2>
					<PayShares
						shares={grossPayShares(combinedYear, combinedTable.lines)}
						idPrefix="both-jobs-"
						name="Both jobs"
						headingLevel={3}
					/>
					<div class="result-block">
						<!-- One yearly column has no payday to name, so the table never reads the pay
						     frequency, and either job's serves -->
						<ResultsTable
							columns={combinedTable.columns}
							lines={combinedTable.lines}
							payFrequency={jobs[0].payFrequency}
							caption="Both jobs: pay and deductions for the year"
							idPrefix="both-jobs-"
						/>
						<p class="note">
							The page takes the two jobs to be with different employers that are not linked, so
							each job works out National Insurance on its own pay.
						</p>
						{#if twoJobsResult.data.hasLoanInEitherJob}
							<p class="note">
								Each job takes student loan repayments on its own pay. If you fill in a Self
								Assessment return, repayments are worked on your total income for the year, less
								what your payslips have already taken.
							</p>
						{/if}
						{#if twoJobsResult.data.hasNationalInsuranceAboveYearlyLimit}
							<p class="note">
								You pay National Insurance in both jobs. There is a yearly limit on the National
								Insurance one person pays across jobs, so you may have paid too much and be able to
								get some back after the year, or to apply to defer it. This calculator does not work
								out that amount.
							</p>
						{/if}
					</div>
					<YearResults
						{summary}
						hasTypedTaxCode={jobs.some(({ taxCode }) => taxCode !== undefined)}
						idPrefix="both-jobs-"
						name="Both jobs"
						headingLevel={3}
					/>
				</section>

				<!-- Each job's own results start closed: both jobs together, above, are what the page
				     is for -->
				{#each jobs as job, index (index)}
					{@const name = `Job ${String(index + 1)}`}
					{@const idPrefix = `job-${String(index + 1)}-`}
					{@const results = twoJobsResult.data.jobs[index]}
					<section class="result-group" aria-labelledby="{idPrefix}heading">
						<h2 id="{idPrefix}heading">{name}</h2>
						<details>
							<summary>
								<span class="summary-name">Full breakdown</span>
								<span class="summary-value">{resultsSummary(results, job.payFrequency)}</span>
							</summary>
							<div class="details-body">
								<PayResults
									input={{ ...job, taxYear, isScottish }}
									{results}
									isPlan5BeforeRepayments={results.isPlan5BeforeRepayments}
									{idPrefix}
									{name}
									headingLevel={3}
								/>
							</div>
						</details>
					</section>
				{/each}
				<DownloadCsv
					fileStem="two-jobs"
					years={jobs.map(({ payFrequency }, index) => ({
						taxYear,
						payFrequency,
						jobNumber: index + 1,
						results: twoJobsResult.data.jobs[index]
					}))}
				/>
			{/if}
		</div>

		<TwoJobsHelp taxYear={pickedTaxYear} isScottish={pickedIsScottish} />
	</div>
</div>
