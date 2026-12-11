<script lang="ts">
	import { chooseTheme, theme } from '#lib/stores/theme.svelte.ts';
	import { THEME_CHOICES } from '#lib/theme.ts';
</script>

<!-- A select rather than three buttons: it names its choices, works with a keyboard and a screen
     reader as built, and is small enough for the bar on a phone -->
<div class="theme-switch">
	<label for="theme">Theme</label>
	<select id="theme" bind:value={() => theme.choice, chooseTheme}>
		{#each THEME_CHOICES as { choice, label } (choice)}
			<option value={choice}>{label}</option>
		{/each}
	</select>
</div>

<style>
	/* At the end of the bar's one row, and beside the site name where the bar has two */
	.theme-switch {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin-left: auto;
	}

	label {
		font-size: var(--text-small);
		font-weight: 700;
	}

	select {
		min-height: var(--target);
		padding: var(--space-1) var(--space-2);
		font-size: max(16px, var(--text-small));
		background-color: var(--field-ground);
		border: var(--edge) solid var(--field-border);
		border-radius: var(--radius-control);
	}

	/* On a small phone the label would push the site name onto two lines, so it is out of sight
	   there. It still names the select for a screen reader, and the select shows its choice.
	   The width is that of app.css's patch for a small phone */
	@media (max-width: 379px) {
		label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
</style>
