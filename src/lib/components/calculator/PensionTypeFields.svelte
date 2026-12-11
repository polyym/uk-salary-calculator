<script lang="ts">
	import type { PensionRelief, PensionType } from '#lib/payroll/pension.ts';
	import type { TaxYear } from '#lib/tax-years.ts';
	import { formatRateBp } from '#lib/money.ts';
	import { PENSION_TYPE_LABELS } from '#lib/option-summaries.ts';
	import { PENSION_TYPE_RULES, reliefAtSourceSharesBp } from '#lib/payroll/pension.ts';

	let {
		type = $bindable(),
		relief = $bindable(),
		taxYear,
		idPrefix
	}: {
		type: PensionType | 'none';
		/** The relief picked, which only a type that lets the visitor pick uses */
		relief: Exclude<PensionRelief, 'salary-sacrifice'>;
		/** The year whose figures the hints give */
		taxYear: TaxYear;
		/** Starts every id and radio group name, so that two jobs on one page each have their own */
		idPrefix: string;
	} = $props();

	const TYPES: readonly (PensionType | 'none')[] = [
		'none',
		'automatic-enrolment',
		'employer-scheme',
		'salary-sacrifice',
		'personal-pension'
	];

	const RELIEF_METHODS: readonly {
		relief: Exclude<PensionRelief, 'salary-sacrifice'>;
		label: string;
	}[] = [
		{ relief: 'net-pay', label: 'Net pay' },
		{ relief: 'relief-at-source', label: 'Relief at source' }
	];

	const reliefAtSourceShares = $derived(reliefAtSourceSharesBp(taxYear));
	const hmrcPercent = $derived(formatRateBp(reliefAtSourceShares.hmrcBp));
	const workerPercent = $derived(formatRateBp(reliefAtSourceShares.workerBp));
</script>

<fieldset
	class="field"
	aria-describedby={type === 'personal-pension' ? `${idPrefix}pension-type-hint` : undefined}
>
	<legend>Type</legend>
	<div class="choices stack">
		{#each TYPES as option (option)}
			<label class="choice">
				<input type="radio" name="{idPrefix}pension-type" value={option} bind:group={type} />
				{PENSION_TYPE_LABELS[option]}
			</label>
		{/each}
	</div>
	<!-- Below the choices, so that none of them moves when it shows -->
	{#if type === 'personal-pension'}
		<p class="hint" id="{idPrefix}pension-type-hint">
			A personal pension always uses relief at source: you pay {workerPercent} from pay after tax, and
			HMRC adds {hmrcPercent}.
		</p>
	{/if}
</fieldset>

{#if type !== 'none' && PENSION_TYPE_RULES[type].relief === 'picked'}
	<fieldset class="field" aria-describedby="{idPrefix}pension-relief-hint">
		<legend>Tax relief</legend>
		<p class="hint" id="{idPrefix}pension-relief-hint">
			Net pay: taken before tax. Relief at source: taken after tax, and HMRC adds {hmrcPercent}.
		</p>
		<div class="choices stack">
			{#each RELIEF_METHODS as option (option.relief)}
				<label class="choice">
					<input
						type="radio"
						name="{idPrefix}pension-relief"
						value={option.relief}
						bind:group={relief}
					/>
					{option.label}
				</label>
			{/each}
		</div>
	</fieldset>
{/if}
