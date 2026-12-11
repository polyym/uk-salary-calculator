<script lang="ts">
	import { page } from '$app/state';
	import { SITE_NAME } from '#lib/constants.ts';
	import { TOOLS } from '#lib/tools.ts';
	import ThemeSwitch from './ThemeSwitch.svelte';
</script>

<header class="site-bar">
	<div class="wrap">
		<a class="site-name" href="/" aria-current={page.url.pathname === '/' ? 'page' : undefined}>
			{SITE_NAME}
		</a>
		<nav class="site-nav" aria-label="Calculators">
			<ul>
				{#each TOOLS as tool (tool.href)}
					<li>
						<a href={tool.href} aria-current={page.url.pathname === tool.href ? 'page' : undefined}>
							{tool.label}
						</a>
					</li>
				{/each}
			</ul>
		</nav>
		<ThemeSwitch />
	</div>
</header>
