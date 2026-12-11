<script lang="ts">
	import type { HourlyInput } from '#lib/calculators/hourly.ts';
	import type { OvertimeChoice } from '#lib/payroll/overtime.ts';
	import type { PayOptions } from '#lib/payroll/payroll.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import PayOptionFields from '#lib/components/calculator/PayOptionFields.svelte';
	import TaxNationField from '#lib/components/calculator/TaxNationField.svelte';
	import TaxYearField from '#lib/components/calculator/TaxYearField.svelte';
	import TextField from '#lib/components/calculator/TextField.svelte';
	import { DEFAULT_HOURS_PER_WEEK_HUNDREDTHS } from '#lib/constants.ts';
	import { formatHundredths, parsePositivePounds } from '#lib/money.ts';
	import { readHoursPerWeek } from '#lib/payroll/overtime.ts';

	let {
		taxYear = $bindable(),
		isScottish = $bindable(),
		onCalculate
	}: {
		/** The year picked in the tax year field, bound so that the rest of the page can follow it */
		taxYear: TaxYear;
		/** True while Scotland is chosen, bound so that the help can follow it */
		isScottish: boolean;
		/** Called on each submit with the inputs, or with none when a field has a message */
		onCalculate: (input?: HourlyInput) => void;
	} = $props();

	// Typed by what the form calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let hourlyRateField: { read: () => Result<number>; focus: () => void };
	let hoursPerWeekField: { read: () => Result<number>; focus: () => void };
	let optionFields: {
		readOnHourlyRate: () => Result<PayOptions<OvertimeChoice>>;
		focus: () => void;
	};

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const hourlyRate = hourlyRateField.read();
		const hoursPerWeek = hoursPerWeekField.read();
		const options = optionFields.readOnHourlyRate();
		if (!hourlyRate.success || !hoursPerWeek.success || !options.success) {
			onCalculate();
			// In page order, so that focus goes to the first field with a message
			const failed = [
				{ success: hourlyRate.success, field: hourlyRateField },
				{ success: hoursPerWeek.success, field: hoursPerWeekField },
				{ success: options.success, field: optionFields }
			].find(({ success }) => !success);
			failed?.field.focus();
			return;
		}
		onCalculate({
			...options.data,
			hourlyRatePence: hourlyRate.data,
			hoursPerWeekHundredths: hoursPerWeek.data,
			taxYear,
			isScottish
		});
	}
</script>

<!-- novalidate: the page checks the fields itself, and the browser's own check would stop
     the submit before it could -->
<form class="fields" novalidate onsubmit={handleSubmit}>
	<TextField
		bind:this={hourlyRateField}
		id="hourly-rate"
		label="Hourly rate"
		hint="Pay for one hour, before tax."
		parse={parsePositivePounds}
		inputmode="decimal"
	/>

	<TextField
		bind:this={hoursPerWeekField}
		id="hours-per-week"
		label="Hours a week"
		hint="The hours you work each week. The page takes them to be the same every week."
		parse={readHoursPerWeek}
		text={formatHundredths(DEFAULT_HOURS_PER_WEEK_HUNDREDTHS)}
		inputmode="decimal"
	/>

	<PayOptionFields bind:this={optionFields} taxYears={[taxYear]} {isScottish} isOnHourlyRate>
		<TaxYearField bind:taxYear />

		<TaxNationField bind:isScottish />
	</PayOptionFields>

	<button class="button" type="submit">Calculate</button>
</form>
