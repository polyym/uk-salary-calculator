<script lang="ts">
	import type { JobInput } from '#lib/calculators/two-jobs.ts';
	import type { SalaryOvertimeChoice } from '#lib/payroll/overtime.ts';
	import type { PayOptions } from '#lib/payroll/payroll.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import PayOptionFields from '#lib/components/calculator/PayOptionFields.svelte';
	import TextField from '#lib/components/calculator/TextField.svelte';
	import { parsePositivePounds } from '#lib/money.ts';
	import { overtimeOnSalary } from '#lib/payroll/overtime.ts';

	let {
		jobNumber,
		taxYear,
		isScottish
	}: {
		/** The job's number on the page, 1 or 2, which names it and starts each of its ids */
		jobNumber: number;
		/**
		 * The form's tax year: the bonus can be paid with its paydays, the tax code is checked
		 * against its bands, and the pension's hints give its figures
		 */
		taxYear: TaxYear;
		/** True while Scotland is chosen above both jobs, which the job's tax code is checked against */
		isScottish: boolean;
	} = $props();

	const idPrefix = $derived(`job-${String(jobNumber)}-`);

	// Typed by what this component calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let payField: { read: () => Result<number>; focus: () => void };
	let optionFields: { read: () => Result<PayOptions<SalaryOvertimeChoice>>; focus: () => void };
	let isPensionIncome = $state(false);
	let isPayWrong = false;

	/**
	 * Reads the job's fields, and shows a message under each wrong field or clears an earlier one.
	 * @returns The job's input, or the first message in page order
	 */
	export function read(): Result<JobInput> {
		const pay = payField.read();
		const options = optionFields.read();
		isPayWrong = !pay.success;
		if (!pay.success) {
			return pay;
		}
		if (!options.success) {
			return options;
		}
		const { payFrequency, paydayDate, taxCode, pension, bonus, overtime } = options.data;
		return {
			success: true,
			data: {
				yearlySalaryPence: pay.data,
				payFrequency,
				paydayDate,
				taxCode,
				pension,
				bonus,
				overtime: overtimeOnSalary(overtime, pay.data),
				isPensionIncome
			}
		};
	}

	/** Moves focus to the first field the last read found wrong. */
	export function focus(): void {
		// The pay comes first on the page, so focus goes to it before the options
		(isPayWrong ? payField : optionFields).focus();
	}
</script>

<fieldset class="field group job">
	<legend>Job {jobNumber}</legend>

	<TextField
		bind:this={payField}
		id="{idPrefix}yearly-pay"
		label="Yearly pay"
		hint="Salary, or the pension if this is a pension. Before tax."
		parse={parsePositivePounds}
		inputmode="decimal"
	/>

	<div class="field">
		<div class="choices">
			<label class="choice wide">
				<input
					type="checkbox"
					bind:checked={isPensionIncome}
					aria-describedby="{idPrefix}pension-income-hint"
				/>
				This is a pension, not a job
			</label>
		</div>
		<p class="hint" id="{idPrefix}pension-income-hint">
			A pension pays no National Insurance or student loan.
		</p>
	</div>

	<!-- The loans are ticked and the nation chosen once, above both jobs -->
	<PayOptionFields
		bind:this={optionFields}
		taxYears={[taxYear]}
		{isScottish}
		hasStudentLoans={false}
		{isPensionIncome}
		{idPrefix}
	/>
</fieldset>

<style>
	/* Each job's name stands above the fields inside it. A legend takes no part in the group's
	   grid, so it keeps its own space below */
	.job > legend {
		margin-bottom: var(--space-4);
		font-size: var(--text-h2);
		line-height: var(--line-tight);
	}
</style>
