<script lang="ts">
	import type { RequiredSalaryInput } from '#lib/calculators/required-salary.ts';
	import type { SalaryOvertimeChoice } from '#lib/payroll/overtime.ts';
	import type { PayOptions } from '#lib/payroll/payroll.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import PayOptionFields from '#lib/components/calculator/PayOptionFields.svelte';
	import TaxNationField from '#lib/components/calculator/TaxNationField.svelte';
	import TaxYearField from '#lib/components/calculator/TaxYearField.svelte';
	import TextField from '#lib/components/calculator/TextField.svelte';
	import { parsePositivePounds } from '#lib/money.ts';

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
		onCalculate: (input?: RequiredSalaryInput) => void;
	} = $props();

	// Typed by what the form calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let monthlyTargetField: { read: () => Result<number>; focus: () => void };
	let optionFields: { read: () => Result<PayOptions<SalaryOvertimeChoice>>; focus: () => void };

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const monthlyTarget = monthlyTargetField.read();
		const options = optionFields.read();
		if (!monthlyTarget.success || !options.success) {
			onCalculate();
			// The target comes first on the page, so focus goes to it before the options
			(monthlyTarget.success ? optionFields : monthlyTargetField).focus();
			return;
		}
		const { payFrequency, taxCode, studentLoans, pension } = options.data;
		onCalculate({
			monthlyTargetPence: monthlyTarget.data,
			payFrequency,
			taxYear,
			taxCode,
			studentLoans,
			pension,
			isScottish
		});
	}
</script>

<!-- novalidate: the page checks the fields itself, and the browser's own check would stop
     the submit before it could -->
<form class="fields" novalidate onsubmit={handleSubmit}>
	<TextField
		bind:this={monthlyTargetField}
		id="monthly-target"
		label="Monthly take-home you want"
		hint="The pay you want to reach your bank account each month, after tax and other deductions."
		parse={parsePositivePounds}
		inputmode="decimal"
	/>

	<PayOptionFields
		bind:this={optionFields}
		taxYears={[taxYear]}
		{isScottish}
		hasPaydayDate={false}
		hasBonusAndOvertime={false}
	>
		<TaxYearField bind:taxYear />

		<TaxNationField bind:isScottish />
	</PayOptionFields>

	<button class="button" type="submit">Calculate</button>
</form>
