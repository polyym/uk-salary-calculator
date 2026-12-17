<script lang="ts">
	import type { HourlyInput } from '#lib/calculators/hourly.ts';
	import { calculateHourlyPay } from '#lib/calculators/hourly.ts';
	import { DownloadCsv, PayResults, YearResults } from '#lib/components/calculator/index.ts';
	import { HourlyForm, HourlyHelp } from '#lib/components/hourly/index.ts';
	import { SEO } from '#lib/components/index.ts';
	import { HUNDREDTHS_PER_WHOLE, WEEKS_PER_YEAR } from '#lib/constants.ts';
	import { formatHundredths, formatPence } from '#lib/money.ts';
	import { createCalculation } from '#lib/stores/calculation.svelte.ts';
	import { calculatorStructuredData } from '#lib/structured-data.ts';
	import { shortTaxYearLabel, TAX_YEARS } from '#lib/tax-years.ts';

	// TAX_YEARS lists the newest year first
	const NEWEST_TAX_YEAR = shortTaxYearLabel(TAX_YEARS[0]);
	const PATH = '/hourly';
	const HEADING = 'Hourly wage calculator';
	const DESCRIPTION =
		'Turn an hourly rate and weekly hours into a yearly salary, and see your take-home pay after income tax and National Insurance. Scottish rates included.';

	// The year and the nation in the form's fields, which can differ from those last calculated
	let pickedTaxYear = $state(TAX_YEARS[0]);
	let pickedIsScottish = $state(false);
	const calculation = createCalculation<HourlyInput>();
	const hourlyPayResult = $derived(
		calculation.input === undefined ? undefined : calculateHourlyPay(calculation.input)
	);
	const hoursWord = $derived(
		calculation.input?.hoursPerWeekHundredths === HUNDREDTHS_PER_WHOLE ? 'hour' : 'hours'
	);
	let resultsArea: HTMLElement;
</script>

<SEO
	title={`Hourly wage calculator UK ${NEWEST_TAX_YEAR}: pay after tax`}
	description={DESCRIPTION}
	path={PATH}
	structuredData={calculatorStructuredData({
		name: HEADING,
		description: DESCRIPTION,
		path: PATH
	})}
/>

<h1>{HEADING}</h1>
<p class="lead">Turn an hourly rate into a yearly salary and take-home pay.</p>

<div class="calculator">
	<HourlyForm
		bind:taxYear={pickedTaxYear}
		bind:isScottish={pickedIsScottish}
		onCalculate={(input?: HourlyInput) => {
			void calculation.show(input, resultsArea);
		}}
	/>

	<div>
		<div class="results" bind:this={resultsArea}>
			<!-- The summary and the message are here from the first render: a live region added
			     together with its text is often not read out. The summary is for a screen reader
			     alone, as the working and the headline panel show the same figures -->
			<p class="visually-hidden" role="status">
				{#if hourlyPayResult?.success}
					{formatPence(hourlyPayResult.data.yearlySalaryPence)} a year. Take-home pay is
					{formatPence(hourlyPayResult.data.takeHome.payslip.takeHomePence)} on a payslip and
					{formatPence(hourlyPayResult.data.takeHome.year.takeHomePence)} for the year.
				{/if}
			</p>
			<!-- In place of the results, since the message is about the inputs as a whole -->
			<p class="failure" role="alert">
				{hourlyPayResult?.success === false ? hourlyPayResult.error : ''}
			</p>

			{#if calculation.input !== undefined && hourlyPayResult?.success}
				{@const { weeklyPayPence, yearlySalaryPence, takeHome } = hourlyPayResult.data}
				<!-- The take-home pay comes first, as on every calculator, so that a phone shows it
				     without scrolling. The working that gave the yearly pay follows the table -->
				<PayResults
					input={{ ...calculation.input, yearlySalaryPence }}
					results={takeHome}
					isPlan5BeforeRepayments={takeHome.isPlan5BeforeRepayments}
				/>
				<section class="result-block" aria-labelledby="weekly-pay-heading">
					<h2 id="weekly-pay-heading">Weekly and yearly pay</h2>
					<p>
						{formatPence(calculation.input.hourlyRatePence)} an hour × {formatHundredths(
							calculation.input.hoursPerWeekHundredths
						)}
						{hoursWord} = {formatPence(weeklyPayPence)} a week, to the nearest penny.
						{formatPence(weeklyPayPence)} × {WEEKS_PER_YEAR} weeks = {formatPence(
							yearlySalaryPence
						)}
						a year.
					</p>
					<p class="note">
						The page takes the hours to be the same every week, so every payday pays the same share
						of the year, as a salary does.
					</p>
				</section>
				<YearResults summary={takeHome} hasTypedTaxCode={calculation.input.taxCode !== undefined} />
				<DownloadCsv
					fileStem="hourly-pay"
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

		<HourlyHelp taxYear={pickedTaxYear} isScottish={pickedIsScottish} />
	</div>
</div>
