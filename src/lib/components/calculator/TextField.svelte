<script lang="ts" generics="T">
	import type { HTMLInputAttributes } from 'svelte/elements';
	import type { Result } from '#lib/result.ts';

	let {
		id,
		label,
		hint,
		parse,
		text = $bindable(''),
		...inputAttributes
	}: {
		/** The input's id, which also starts the ids of its hint and message */
		id: string;
		label: string;
		hint?: string;
		parse: (text: string) => Result<T>;
		/**
		 * The text typed. A parent that shows and hides the field binds it, so that the text
		 * stays when the field comes back
		 */
		text?: string;
	} & Pick<
		HTMLInputAttributes,
		'autocapitalize' | 'autocomplete' | 'inputmode' | 'spellcheck'
	> = $props();

	let error = $state('');
	let input: HTMLInputElement | null = null;

	const describedBy = $derived(hint === undefined ? `${id}-error` : `${id}-hint ${id}-error`);

	/**
	 * Reads the field's text, and shows the message under the field or clears an earlier one. A
	 * closed section around a field with a message is opened.
	 * @returns What `parse` gives for the text
	 */
	export function read(): Result<T> {
		const result = parse(text);
		error = result.success ? '' : result.error;
		if (!result.success) {
			// Through the element rather than state, which would reach the page only after the form
			// has moved focus: a field inside a closed <details> cannot take focus
			const section = input?.closest('details');
			if (section != null) {
				section.open = true;
			}
		}
		return result;
	}

	/** Moves focus to the field, as after a submit that found its text wrong. */
	export function focus(): void {
		input?.focus();
	}
</script>

<div class="field">
	<label for={id}>{label}</label>
	{#if hint !== undefined}
		<p class="hint" id="{id}-hint">{hint}</p>
	{/if}
	<input
		{id}
		type="text"
		{...inputAttributes}
		bind:value={text}
		bind:this={input}
		aria-invalid={error !== ''}
		aria-describedby={describedBy}
	/>
	<!-- An alert, so that the message is read out even when focus is already on the field, as it
	     is after Enter is pressed there. On the page while empty too, as a screen reader may miss
	     an alert that arrives already holding its message -->
	<p class="error" id="{id}-error" role="alert">{error}</p>
</div>
