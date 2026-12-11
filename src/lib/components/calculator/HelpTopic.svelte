<script lang="ts">
	import type { Snippet } from 'svelte';

	let {
		title,
		isOpen = false,
		children
	}: {
		title: string;
		/** True for the topic a page shows open at first */
		isOpen?: boolean;
		/** The topic's list items */
		children: Snippet;
	} = $props();
</script>

<details open={isOpen}>
	<summary><h3 class="summary-name">{title}</h3></summary>
	<ul>
		{@render children()}
	</ul>
</details>
