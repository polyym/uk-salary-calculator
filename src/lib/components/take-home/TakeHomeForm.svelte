<script lang="ts">
	import type { SalaryOvertimeChoice } from '#lib/payroll/overtime.ts';
	import type { PayOptions, PayrollInput } from '#lib/payroll/payroll.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import PayOptionFields from '#lib/components/calculator/PayOptionFields.svelte';
	import TaxNationField from '#lib/components/calculator/TaxNationField.svelte';
	import TaxYearField from '#lib/components/calculator/TaxYearField.svelte';
	import TextField from '#lib/components/calculator/TextField.svelte';
	import { parsePounds } from '#lib/money.ts';
	import { overtimeOnSalary } from '#lib/payroll/overtime.ts';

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
		onCalculate: (input?: PayrollInput) => void;
	} = $props();

	// Typed by what the form calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let salaryField: { read: () => Result<number>; focus: () => void };
	let optionFields: { read: () => Result<PayOptions<SalaryOvertimeChoice>>; focus: () => void };

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		const salary = salaryField.read();
		const options = optionFields.read();
		if (!salary.success || !options.success) {
			onCalculate();
			// The salary comes first on the page, so focus goes to it before the options
			(salary.success ? optionFields : salaryField).focus();
			return;
		}
		onCalculate({
			...options.data,
			yearlySalaryPence: salary.data,
			taxYear,
			isScottish,
			overtime: overtimeOnSalary(options.data.overtime, salary.data)
		});
	}
</script>

<!-- novalidate: the page checks the fields itself, and the browser's own check would stop
     the submit before it could -->
<form class="fields" novalidate onsubmit={handleSubmit}>
	<TextField
		bind:this={salaryField}
		id="salary"
		label="Yearly salary"
		hint="Pay for the whole year, before tax."
		parse={parsePounds}
		inputmode="decimal"
	/>

	<PayOptionFields bind:this={optionFields} taxYears={[taxYear]} {isScottish}>
		<TaxYearField bind:taxYear />

		<TaxNationField bind:isScottish />
	</PayOptionFields>

	<button class="button" type="submit">Calculate</button>
</form>
