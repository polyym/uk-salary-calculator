<script lang="ts">
	import type { StudentLoans } from '#lib/payroll/student-loans.ts';
	import type { StudentLoanPlan } from '#lib/tax-years.ts';
	import { POSTGRADUATE_LOAN_LABEL, studentLoansSummary } from '#lib/option-summaries.ts';
	import { STUDENT_LOAN_PLANS } from '#lib/payroll/student-loans.ts';
	import OptionSection from './OptionSection.svelte';

	let plans: StudentLoanPlan[] = $state([]);
	let hasPostgraduateLoan = $state(false);

	/**
	 * Reads the ticked loans. Any mix of boxes is allowed, so there is no message to show.
	 * @returns The loans, or undefined when no box is ticked
	 */
	export function read(): StudentLoans | undefined {
		if (plans.length === 0 && !hasPostgraduateLoan) {
			return undefined;
		}
		// A copy, so that ticks after a calculation do not change the loans it was given
		return { plans: [...plans], hasPostgraduateLoan };
	}
</script>

<OptionSection name="Student loans" value={studentLoansSummary(plans, hasPostgraduateLoan)}>
	<!-- The section's row shows the name, so the legend is for a screen reader alone -->
	<fieldset class="field" aria-describedby="student-loans-hint">
		<legend class="visually-hidden">Student loans</legend>
		<p class="hint" id="student-loans-hint">
			Tick each one you repay. GOV.UK's <a
				href="https://www.gov.uk/repaying-your-student-loan/which-repayment-plan-you-are-on"
			>
				Which repayment plan you're on
			</a> page says which you have.
		</p>
		<div class="choices">
			{#each STUDENT_LOAN_PLANS as { plan, label } (plan)}
				<label class="choice">
					<input type="checkbox" value={plan} bind:group={plans} />
					{label}
				</label>
			{/each}
			<!-- A row of its own, as it is a separate loan and its label is the longest -->
			<label class="choice wide">
				<input type="checkbox" bind:checked={hasPostgraduateLoan} />
				{POSTGRADUATE_LOAN_LABEL}
			</label>
		</div>
	</fieldset>
</OptionSection>
