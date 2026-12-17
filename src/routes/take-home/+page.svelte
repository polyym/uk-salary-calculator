<script lang="ts">
	import type { PayrollInput } from '#lib/payroll/payroll.ts';
	import { calculateTakeHome } from '#lib/calculators/results.ts';
	import {
		DownloadCsv,
		PayResults,
		TakeHomeHelp,
		YearResults
	} from '#lib/components/calculator/index.ts';
	import { CommonSalaries, TakeHomeForm } from '#lib/components/take-home/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { formatPence } from '#lib/money.ts';
	import { createCalculation } from '#lib/stores/calculation.svelte.ts';
	import { calculatorStructuredData } from '#lib/structured-data.ts';
	import { shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const NEWEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS[0]);
	const PATH = '/take-home';
	const HEADING = 'Take-home pay calculator';
	const DESCRIPTION =
		'See your take-home pay on each payslip and for the year, after income tax, National Insurance, pension and student loans. Scottish rates included.';

	// The year and the nation in the form's fields, which can differ from those last calculated
	let pickedTaxYear = $state(TAX_YEARS[0]);
	let pickedIsScottish = $state(false);
	const calculation = createCalculation<PayrollInput>();
	const takeHomeResult = $derived(
		calculation.input === undefined ? undefined : calculateTakeHome(calculation.input)
	);
	let resultsArea: HTMLElement;
</script>

<SEO
	title={`Take-home pay calculator UK ${NEWEST_TAX_YEAR}: salary after tax`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={calculatorStructuredData({
		name: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>
<p class="lead">See your net pay from a yearly salary, payslip by payslip.</p>

<div class="calculator">
	<TakeHomeForm
		bind:taxYear={pickedTaxYear}
		bind:isScottish={pickedIsScottish}
		onCalculate={(input?: PayrollInput) => {
			void calculation.show(input, resultsArea);
		}}
	/>

	<div>
		<div class="results" bind:this={resultsArea}>
			<!-- The summary and the message are here from the first render: a live region added
			     together with its text is often not read out. The summary is for a screen reader
			     alone, as the headline panel shows the same figures -->
			<p class="visually-hidden" role="status">
				{#if takeHomeResult?.success}
					Take-home pay is {formatPence(takeHomeResult.data.payslip.takeHomePence)} on a payslip and
					{formatPence(takeHomeResult.data.year.takeHomePence)} for the year.
				{/if}
			</p>
			<!-- In place of the results, since the message is about the inputs as a whole -->
			<p class="failure" role="alert">
				{takeHomeResult?.success === false ? takeHomeResult.error : ''}
			</p>

			{#if calculation.input !== undefined && takeHomeResult?.success}
				<PayResults
					input={calculation.input}
					results={takeHomeResult.data}
					isPlan5BeforeRepayments={takeHomeResult.data.isPlan5BeforeRepayments}
				/>
				<YearResults
					summary={takeHomeResult.data}
					hasTypedTaxCode={calculation.input.taxCode !== undefined}
				/>
				<DownloadCsv
					fileStem="take-home-pay"
					years={[
						{
							taxYear: calculation.input.taxYear,
							payFrequency: calculation.input.payFrequency,
							results: takeHomeResult.data
						}
					]}
				/>
			{/if}
		</div>

		<TakeHomeHelp taxYear={pickedTaxYear} isScottish={pickedIsScottish} />
	</div>
</div>

<CommonSalaries taxYear={TAX_YEARS[0]} />
