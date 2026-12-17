<script lang="ts">
	import type { YearComparisonInput } from '#lib/calculators/year-comparison.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import { compareYears, inYearOrder } from '#lib/calculators/year-comparison.ts';
	import {
		DownloadCsv,
		PayResults,
		ResultsTable,
		YearResults
	} from '#lib/components/calculator/index.ts';
	import { YearComparisonForm, YearComparisonHelp } from '#lib/components/year-comparison/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { formatChangePence, formatPence } from '#lib/money.ts';
	import { resultsSummary } from '#lib/option-summaries.ts';
	import { createCalculation } from '#lib/stores/calculation.svelte.ts';
	import { calculatorStructuredData } from '#lib/structured-data.ts';
	import { shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const NEWEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS[0]);
	const OLDEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS.toReversed()[0]);
	const PATH = '/year-comparison';
	const HEADING = 'Compare take-home pay between tax years';
	const DESCRIPTION = `Compare take-home pay on the same salary in two tax years from ${OLDEST_TAX_YEAR} to ${NEWEST_TAX_YEAR}, with Scottish or rest of UK income tax rates.`;

	// The years in the form's two fields, which can differ from the years last calculated. TAX_YEARS
	// lists the newest year first, so the two fields start on the two newest years
	let firstTaxYear = $state(TAX_YEARS[1]);
	// Kept while the first field holds the same year, so that the pick returns when it moves off
	let secondPick = $state(TAX_YEARS[0]);
	// The two years must differ, so the second list leaves out the first field's year. Matched by
	// start year, as $state wraps each year it holds and so never holds the object TAX_YEARS does
	const secondTaxYears = $derived(
		TAX_YEARS.filter(({ startYear }) => startYear !== firstTaxYear.startYear)
	);
	const secondTaxYear = $derived(
		secondTaxYears.find(({ startYear }) => startYear === secondPick.startYear) ?? secondTaxYears[0]
	);
	const [, laterPickedTaxYear] = $derived(inYearOrder(firstTaxYear, secondTaxYear));
	// The nation in the form's field, which can differ from the one last calculated
	let pickedIsScottish = $state(false);
	const calculation = createCalculation<YearComparisonInput>();
	const comparison = $derived(
		calculation.input === undefined ? undefined : compareYears(calculation.input)
	);
	const years = $derived([
		{
			idPrefix: 'earlier-',
			taxYear: calculation.input?.earlierTaxYear,
			result: comparison?.earlier
		},
		{ idPrefix: 'later-', taxYear: calculation.input?.laterTaxYear, result: comparison?.later }
	]);
	// The years that worked out, as a year with a message has no payslips for the file
	const yearsForCsv = $derived(
		years.flatMap(({ taxYear, result }) =>
			calculation.input !== undefined && taxYear !== undefined && result?.success
				? { taxYear, payFrequency: calculation.input.payFrequency, results: result.data }
				: []
		)
	);
	let resultsArea: HTMLElement;
</script>

<SEO
	title={`Compare tax years: UK take-home pay ${OLDEST_TAX_YEAR} to ${NEWEST_TAX_YEAR}`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={calculatorStructuredData({
		name: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>
<p class="lead">See what the same salary takes home in two tax years.</p>

<div class="calculator">
	<!-- The second year through a pick and a fallback rather than bound to state, so that a first
	     year that takes the pick moves the second to another year with no effect to keep them
	     apart -->
	<YearComparisonForm
		bind:firstTaxYear
		bind:secondTaxYear={
			() => secondTaxYear,
			(year: TaxYear) => {
				secondPick = year;
			}
		}
		{secondTaxYears}
		bind:isScottish={pickedIsScottish}
		onCalculate={(input?: YearComparisonInput) => {
			void calculation.show(input, resultsArea);
		}}
	/>

	<div>
		<div class="results" bind:this={resultsArea}>
			<!-- Here from the first render: a live region added together with its text is often
			     not read out. It is for a screen reader alone, as the headline panel and each
			     year's own show the same figures -->
			<p class="visually-hidden" role="status">
				{#if calculation.input !== undefined && comparison !== undefined}
					{@const { earlier, later, changes } = comparison}
					{#if earlier.success && later.success && changes !== undefined}
						Take-home pay is {formatPence(earlier.data.year.takeHomePence)} in
						{calculation.input.earlierTaxYear.label} and {formatPence(
							later.data.year.takeHomePence
						)} in
						{calculation.input.laterTaxYear.label}, a change of {formatChangePence(
							changes.takeHomeChangePence
						)}.
					{:else if earlier.success}
						Take-home pay is {formatPence(earlier.data.year.takeHomePence)} in
						{calculation.input.earlierTaxYear.label}.
					{:else if later.success}
						Take-home pay is {formatPence(later.data.year.takeHomePence)} in
						{calculation.input.laterTaxYear.label}.
					{/if}
				{/if}
			</p>

			{#if calculation.input !== undefined && comparison?.changes !== undefined}
				{@const { earlierTaxYear, laterTaxYear } = calculation.input}
				<section class="summary-panel" aria-labelledby="change-heading">
					<h2 id="change-heading">
						Change in take-home pay between {earlierTaxYear.label} and {laterTaxYear.label}
					</h2>
					<div class="summary-figures">
						<p class="figure-main">
							<strong>{formatChangePence(comparison.changes.takeHomeChangePence)}</strong>
							<span class="per">a year</span>
						</p>
					</div>
					<p class="summary-line">
						The change is the {laterTaxYear.label} figure less the {earlierTaxYear.label} figure.
					</p>
				</section>
				<div class="result-block">
					<ResultsTable
						columns={comparison.changes.columns}
						lines={comparison.changes.lines}
						payFrequency={calculation.input.payFrequency}
						caption="Pay and deductions by tax year"
						idPrefix="change-"
					/>
					{#if comparison.changes.extraPaydayTaxYear !== undefined}
						<p class="note">
							{comparison.changes.extraPaydayTaxYear.label} has an extra payday, so its yearly figures
							are about one payslip higher than the other year's.
						</p>
					{/if}
				</div>
			{/if}

			<!-- Each year's section, with the alert in place of its results, is here from the first
			     render as the summary is. Its heading comes with the results, which start closed:
			     the table above already sets the two years side by side -->
			{#each years as { idPrefix, taxYear, result } (idPrefix)}
				<section
					class="result-group"
					aria-labelledby={taxYear === undefined ? undefined : `${idPrefix}year-heading`}
				>
					{#if taxYear !== undefined}
						<h2 id="{idPrefix}year-heading">{taxYear.label}</h2>
					{/if}
					<p class="failure" role="alert">{result?.success === false ? result.error : ''}</p>
					{#if calculation.input !== undefined && taxYear !== undefined && result?.success}
						<details>
							<summary>
								<span class="summary-name">Full breakdown</span>
								<span class="summary-value">
									{resultsSummary(result.data, calculation.input.payFrequency)}
								</span>
							</summary>
							<div class="details-body">
								<PayResults
									input={{ ...calculation.input, taxYear }}
									results={result.data}
									isPlan5BeforeRepayments={result.data.isPlan5BeforeRepayments}
									{idPrefix}
									name={taxYear.label}
									headingLevel={3}
								/>
								<YearResults
									summary={result.data}
									hasTypedTaxCode={calculation.input.taxCode !== undefined}
									{idPrefix}
									name={taxYear.label}
									headingLevel={3}
								/>
							</div>
						</details>
					{/if}
				</section>
			{/each}
			{#if yearsForCsv.length > 0}
				<DownloadCsv fileStem="tax-year-comparison" years={yearsForCsv} />
			{/if}
		</div>

		<YearComparisonHelp taxYear={laterPickedTaxYear} isScottish={pickedIsScottish} />
	</div>
</div>

<style>
	/* A year's section is on the page before its results, for the message inside it. Out of the
	   grid until its heading comes, it takes no row, no gap and no rule */
	.result-group:not(:has(h2)) {
		position: absolute;
	}
</style>
