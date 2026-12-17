<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		children
	}: {
		title: string;
		/** The topic's list items */
		children: Snippet;
	} = $props();
</script>

<details>
	<summary><h3 class="summary-name">{title}</h3></summary>
	<ul>
		{@render children()}
	</ul>
</details>
