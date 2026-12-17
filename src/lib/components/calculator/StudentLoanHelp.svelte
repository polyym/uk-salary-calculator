<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { TaxYear } from '#lib/tax-years.ts';
	import { STUDENT_LOANS_GUIDE } from '#lib/guides/guides.ts';
	import { formatRateBp, formatWholePounds } from '#lib/money.ts';
	import { STUDENT_LOAN_PLANS } from '#lib/payroll/student-loans.ts';
	import HelpTopic from './HelpTopic.svelte';

	let {
		taxYear,
		children
	}: {
		/** The year whose figures the help gives */
		taxYear: TaxYear;
		/** List items shown after these, for a page with a payday date */
		children?: Snippet;
	} = $props();

	const THRESHOLD_LIST_FORMAT = new Intl.ListFormat('en-GB');

	// Regulation 44(1)(a) of the Education (Student Loans) (Repayment) Regulations 2009 sets one
	// rate for every undergraduate plan, so the first plan's rate stands for all
	const planRate = $derived(formatRateBp(taxYear.studentLoanPlans[0].rateBp));
	// A plan with no repayments in the year has no figures, as Plan 5 before 2026 to 2027
	const thresholds = $derived(
		THRESHOLD_LIST_FORMAT.format([
			...STUDENT_LOAN_PLANS.flatMap(({ plan, label }) => {
				const figures = taxYear.studentLoanPlans.find((yearPlan) => yearPlan.plan === plan);
				return figures === undefined
					? []
					: `${formatWholePounds(figures.yearlyThresholdPence)} for ${label}`;
			}),
			`${formatWholePounds(taxYear.postgraduateLoan.yearlyThresholdPence)} for the postgraduate loan`
		])
	);
</script>

<HelpTopic title="Student loans">
	<li>
		Each payday repays {planRate} of the pay above the plan's threshold for that pay period, and the postgraduate
		loan {formatRateBp(taxYear.postgraduateLoan.rateBp)}, each rounded down to the pound.
	</li>
	<li>In {taxYear.label} the yearly thresholds are {thresholds}.</li>
	<li>
		With more than one plan ticked, payroll takes one repayment, worked on the lowest of their
		thresholds. A postgraduate loan is repaid as well.
	</li>
	<li>Plan 5 repayments began on 6 April 2026.</li>
	<li>
		The postgraduate loan box is for master's and doctoral loans from Student Finance England or
		Student Finance Wales. A postgraduate loan from the Student Awards Agency Scotland is Plan 4,
		and one from Student Finance Northern Ireland is Plan 1.
	</li>
	<li>
		If payroll took repayments but your income for the year was below the threshold, you can ask the
		Student Loans Company for a refund after the year ends.
	</li>
	{@render children?.()}
	<li>
		The guide
		<a href={STUDENT_LOANS_GUIDE.href}>{STUDENT_LOANS_GUIDE.title}</a> explains the plans, bonuses, two
		jobs and refunds.
	</li>
</HelpTopic>
