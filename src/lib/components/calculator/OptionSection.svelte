<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		name,
		value,
		children
	}: {
		name: string;
		/** What the fields inside hold, in a few words, which shows while the section is closed too */
		value: string;
		children: Snippet;
	} = $props();
</script>

<!-- An optional input: closed until the visitor opens it, or until TextField opens it to show a
     message. The fields inside stay on the page while it is closed, so they keep what they hold -->
<details>
	<summary>
		<span class="summary-name">{name}</span>
		<span class="summary-value">{value}</span>
	</summary>
	<div class="details-body">
		{@render children()}
	</div>
</details>
