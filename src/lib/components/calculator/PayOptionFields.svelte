<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Bonus } from '#lib/payroll/bonus.ts';
	import type { OvertimeChoice, SalaryOvertimeChoice } from '#lib/payroll/overtime.ts';
	import type { PayOptions } from '#lib/payroll/payroll.ts';
	import type { Pension } from '#lib/payroll/pension.ts';
	import type { StudentLoans } from '#lib/payroll/student-loans.ts';
	import type { TaxCode } from '#lib/payroll/tax-code.ts';
	import type { Result } from '#lib/result.ts';
	import type { PayFrequency, TaxYear } from '#lib/tax-years.ts';
	import { findPaydays } from '#lib/payroll/paydays.ts';
	import { isPercentageOfGrossPay, PENSION_STARTING_CHOICES } from '#lib/payroll/pension.ts';
	import BonusFields from './BonusFields.svelte';
	import OvertimeFields from './OvertimeFields.svelte';
	import PaydayDateField from './PaydayDateField.svelte';
	import PayFrequencyField from './PayFrequencyField.svelte';
	import PensionFields from './PensionFields.svelte';
	import StudentLoanFields from './StudentLoanFields.svelte';
	import TaxCodeField from './TaxCodeField.svelte';

	let {
		taxYears,
		isScottish,
		children,
		hasPaydayDate = true,
		hasStudentLoans = true,
		hasBonusAndOvertime = true,
		isOnHourlyRate = false,
		isPensionIncome = false,
		idPrefix = ''
	}: {
		/** The years worked out, newest first: the pension's hints give the newest's figures */
		taxYears: readonly TaxYear[];
		/** True while Scotland is chosen, which a typed tax code is checked against */
		isScottish: boolean;
		/** The tax year field or fields and the nation field, shown after the pay frequency */
		children?: Snippet;
		hasPaydayDate?: boolean;
		hasStudentLoans?: boolean;
		hasBonusAndOvertime?: boolean;
		/** True for pay by the hour, whose typed rate overtime by hours is paid on */
		isOnHourlyRate?: boolean;
		/** True when the pay is a pension, which has no workplace pension, bonus or overtime */
		isPensionIncome?: boolean;
		/** Starts every id and radio group name, so that two jobs on one page each have their own */
		idPrefix?: string;
	} = $props();

	// Typed by what this component calls rather than as the components, whose types lint cannot
	// read from a .svelte file; svelte-check still checks each against its component
	let taxCodeField: { read: () => Result<TaxCode | undefined>; focus: () => void };
	let pensionFields: { read: () => Result<Pension | undefined>; focus: () => void };
	// State, as each comes and goes with the props above. The payday date below is also read
	// through the payday field, which Svelte sets after the first render. Its type goes to $state
	// itself: as an annotation, TypeScript would take the field to be null in the derived date
	let paydayField = $state<{
		read: () => Result<undefined>;
		focus: () => void;
		paydayDate: () => string | undefined;
	} | null>(null);
	let studentLoanFields: { read: () => StudentLoans | undefined } | null = $state(null);
	let bonusFields: { read: () => Result<Bonus | undefined>; focus: () => void } | null =
		$state(null);
	let overtimeFields: {
		read: () => Result<SalaryOvertimeChoice | undefined>;
		readOnHourlyRate: () => Result<OvertimeChoice | undefined>;
		focus: () => void;
	} | null = $state(null);
	let payFrequency: PayFrequency = $state('monthly');
	let pensionType = $state(PENSION_STARTING_CHOICES.type);
	let pensionContributionKind = $state(PENSION_STARTING_CHOICES.contributionKind);
	let pensionBase = $state(PENSION_STARTING_CHOICES.base);
	// The first field the last read found wrong, in page order
	let wrongField: { focus: () => void } | null = null;

	const paydayDate = $derived(paydayField?.paydayDate());
	// With two years, the bonus can be paid only with an ordinary payday, the same in every year:
	// a payday date can give one year an extra payday that the other lacks
	const calendar = $derived(
		findPaydays(payFrequency, taxYears[0].startYear, taxYears.length === 1 ? paydayDate : undefined)
	);
	const isOnGrossPay = $derived(
		isPercentageOfGrossPay(pensionType, pensionContributionKind, pensionBase)
	);

	/**
	 * Reads the options, with overtime on a salary, and shows a message under each wrong field or
	 * clears an earlier one. A field the group leaves out or hides is not read, and gives none.
	 * @returns The options, or the first message in page order
	 */
	export function read(): Result<PayOptions<SalaryOvertimeChoice>> {
		return readOptions(() => overtimeFields?.read());
	}

	/** Reads the options as `read` does, with overtime on pay by the hour. */
	export function readOnHourlyRate(): Result<PayOptions<OvertimeChoice>> {
		return readOptions(() => overtimeFields?.readOnHourlyRate());
	}

	/** Moves focus to the first field the last read found wrong. */
	export function focus(): void {
		wrongField?.focus();
	}

	function readOptions<T extends OvertimeChoice>(
		readOvertime: () => Result<T | undefined> | undefined
	): Result<PayOptions<T>> {
		const payday = paydayField?.read();
		const taxCode = taxCodeField.read();
		let pension: Result<Pension | undefined> | undefined;
		let bonus: Result<Bonus | undefined> | undefined;
		let overtime: Result<T | undefined> | undefined;
		if (!isPensionIncome) {
			pension = pensionFields.read();
			bonus = bonusFields?.read();
			overtime = readOvertime();
		}
		// In page order, so that focus goes to the first field with a message
		if (payday?.success === false) {
			wrongField = paydayField;
			return payday;
		}
		if (!taxCode.success) {
			wrongField = taxCodeField;
			return taxCode;
		}
		if (pension?.success === false) {
			wrongField = pensionFields;
			return pension;
		}
		if (bonus?.success === false) {
			wrongField = bonusFields;
			return bonus;
		}
		if (overtime?.success === false) {
			wrongField = overtimeFields;
			return overtime;
		}
		wrongField = null;
		return {
			success: true,
			data: {
				payFrequency,
				paydayDate,
				taxCode: taxCode.data,
				studentLoans: studentLoanFields?.read(),
				pension: pension?.data,
				bonus: bonus?.data,
				overtime: overtime?.data
			}
		};
	}
</script>

<PayFrequencyField bind:payFrequency {idPrefix} />

{@render children?.()}

{#if hasPaydayDate}
	<PaydayDateField bind:this={paydayField} {payFrequency} {idPrefix} />
{/if}

<div class="options">
	<TaxCodeField bind:this={taxCodeField} {taxYears} {isScottish} {idPrefix} />

	{#if hasStudentLoans}
		<StudentLoanFields bind:this={studentLoanFields} />
	{/if}

	<!-- A pension is not pay for hours worked, so it has no workplace pension, bonus or overtime.
	     Hidden rather than removed, so that each choice and amount is still there if the pay stops
	     being a pension -->
	<div hidden={isPensionIncome}>
		<PensionFields
			bind:this={pensionFields}
			bind:type={pensionType}
			bind:contributionKind={pensionContributionKind}
			bind:base={pensionBase}
			taxYear={taxYears[0]}
			{idPrefix}
		/>

		{#if hasBonusAndOvertime}
			<BonusFields bind:this={bonusFields} {calendar} {payFrequency} {isOnGrossPay} {idPrefix} />

			<OvertimeFields bind:this={overtimeFields} {isOnGrossPay} {isOnHourlyRate} {idPrefix} />
		{/if}
	</div>
</div>
