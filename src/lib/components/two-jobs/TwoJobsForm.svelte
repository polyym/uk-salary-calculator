<script lang="ts">
	import type { JobInput, TwoJobsInput } from '#lib/calculators/two-jobs.ts';
	import type { StudentLoans } from '#lib/payroll/student-loans.ts';
	import type { Result } from '#lib/result.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import StudentLoanFields from '#lib/components/calculator/StudentLoanFields.svelte';
	import TaxNationField from '#lib/components/calculator/TaxNationField.svelte';
	import TaxYearField from '#lib/components/calculator/TaxYearField.svelte';
	import JobFields from './JobFields.svelte';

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
		onCalculate: (input?: TwoJobsInput) => void;
	} = $props();

	// Typed by what the form calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let studentLoanFields: { read: () => StudentLoans | undefined };
	let firstJobFields: { read: () => Result<JobInput>; focus: () => void };
	let secondJobFields: { read: () => Result<JobInput>; focus: () => void };

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		// Both jobs are read, so that each shows its own messages
		const firstJob = firstJobFields.read();
		const secondJob = secondJobFields.read();
		if (!firstJob.success || !secondJob.success) {
			onCalculate();
			// Job 1 comes first on the page, so focus goes to its first wrong field before job 2's
			(firstJob.success ? secondJobFields : firstJobFields).focus();
			return;
		}
		onCalculate({
			taxYear,
			studentLoans: studentLoanFields.read(),
			isScottish,
			jobs: [firstJob.data, secondJob.data]
		});
	}
</script>

<!-- novalidate: the page checks the fields itself, and the browser's own check would stop
     the submit before it could -->
<form class="fields" novalidate onsubmit={handleSubmit}>
	<TaxYearField bind:taxYear />

	<!-- One person pays income tax in one place, so the choice is made once, above both jobs -->
	<TaxNationField bind:isScottish />

	<div class="options">
		<StudentLoanFields bind:this={studentLoanFields} />
	</div>

	<JobFields bind:this={firstJobFields} jobNumber={1} {taxYear} {isScottish} />

	<JobFields bind:this={secondJobFields} jobNumber={2} {taxYear} {isScottish} />

	<button class="button" type="submit">Calculate</button>
</form>
