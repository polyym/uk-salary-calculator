<script lang="ts">
	import type { RequiredSalaryInput } from '#lib/calculators/required-salary.ts';
	import { findRequiredSalary } from '#lib/calculators/required-salary.ts';
	import { DownloadCsv, PayResults, YearResults } from '#lib/components/calculator/index.ts';
	import { RequiredSalaryForm, RequiredSalaryHelp } from '#lib/components/required-salary/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { MONTHS_PER_YEAR } from '#lib/constants.ts';
	import { formatPence, formatWholePounds } from '#lib/money.ts';
	import { createCalculation } from '#lib/stores/calculation.svelte.ts';
	import { calculatorStructuredData } from '#lib/structured-data.ts';
	import { shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const NEWEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS[0]);
	const PATH = '/required-salary';
	const HEADING = 'Required salary calculator';
	const DESCRIPTION =
		'Enter the monthly take-home pay you want and see the lowest salary that gives it after tax, in Scotland or the rest of the UK.';

	// The year and the nation in the form's fields, which can differ from those last calculated
	let pickedTaxYear = $state(TAX_YEARS[0]);
	let pickedIsScottish = $state(false);
	const calculation = createCalculation<RequiredSalaryInput>();
	// A plain copy for the search, which can run tens of thousands of payroll years: reading the
	// inputs through the state proxy in each one makes the page about ten times slower
	const requiredSalaryResult = $derived(
		calculation.input === undefined
			? undefined
			: findRequiredSalary($state.snapshot(calculation.input))
	);
	let resultsArea: HTMLElement;
</script>

<SEO
	title={`Required salary calculator UK: net to gross ${NEWEST_TAX_YEAR}`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={calculatorStructuredData({
		name: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>

<div class="calculator">
	<RequiredSalaryForm
		bind:taxYear={pickedTaxYear}
		bind:isScottish={pickedIsScottish}
		onCalculate={(input?: RequiredSalaryInput) => {
			void calculation.show(input, resultsArea);
		}}
	/>

	<div>
		<div class="results" bind:this={resultsArea}>
			<!-- The summary and the message are here from the first render: a live region added
			     together with its text is often not read out. The summary is for a screen reader
			     alone, as the headline panel shows the same figure -->
			<p class="visually-hidden" role="status">
				{#if requiredSalaryResult?.success}
					You need a salary of {formatWholePounds(requiredSalaryResult.data.yearlySalaryPence)} a year.
				{/if}
			</p>
			<!-- In place of the results, since the message is about the inputs as a whole -->
			<p class="failure" role="alert">
				{requiredSalaryResult?.success === false ? requiredSalaryResult.error : ''}
			</p>

			{#if calculation.input !== undefined && requiredSalaryResult?.success}
				{@const { yearlySalaryPence, yearlyTargetPence, takeHome, paydaysBelowTarget } =
					requiredSalaryResult.data}
				<section class="summary-panel" aria-labelledby="salary-heading">
					<h2 id="salary-heading">The salary you need</h2>
					<div class="summary-figures">
						<p class="figure-main">
							<strong>{formatWholePounds(yearlySalaryPence)}</strong>
							<span class="per">a year</span>
						</p>
					</div>
					<p class="summary-line">
						Take-home pay for the year is {formatPence(takeHome.year.takeHomePence)}, at least
						{MONTHS_PER_YEAR} × {formatPence(calculation.input.monthlyTargetPence)} = {formatPence(
							yearlyTargetPence
						)}.
					</p>
				</section>
				<section class="result-block" aria-labelledby="target-heading">
					<h2 id="target-heading">Take-home pay against your target</h2>
					{#if paydaysBelowTarget.length > 0}
						<p>
							Tax moves by a few pence from month to month, so these payslips take home a little
							less than your target. The year as a whole meets it.
						</p>
						<ul class="paydays">
							{#each paydaysBelowTarget as payday (payday.paydayNumber)}
								<li>
									Month {payday.taxPeriod}: {formatPence(payday.takeHomePence)},
									{formatPence(payday.shortfallPence)} below your target
								</li>
							{/each}
						</ul>
					{/if}
					<p class="note">The search uses a tax year with no extra payday.</p>
				</section>
				<section class="result-group" aria-labelledby="at-salary-heading">
					<h2 id="at-salary-heading">
						On a salary of {formatWholePounds(yearlySalaryPence)}
					</h2>
					<PayResults
						input={{ ...calculation.input, yearlySalaryPence }}
						results={takeHome}
						isPlan5BeforeRepayments={takeHome.isPlan5BeforeRepayments}
						headingLevel={3}
					/>
					<YearResults
						summary={takeHome}
						hasTypedTaxCode={calculation.input.taxCode !== undefined}
						headingLevel={3}
					/>
				</section>
				<DownloadCsv
					fileStem="required-salary"
					years={[
						{
							taxYear: calculation.input.taxYear,
							payFrequency: calculation.input.payFrequency,
							results: takeHome
						}
					]}
				/>
			{/if}
		</div>

		<RequiredSalaryHelp taxYear={pickedTaxYear} isScottish={pickedIsScottish} />
	</div>
</div>

<style>
	.paydays {
		padding-left: var(--space-5);
	}
</style>
