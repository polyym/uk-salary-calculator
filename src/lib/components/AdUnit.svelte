<script lang="ts">
	import { onMount } from 'svelte';
	import { ADSENSE_PUBLISHER_ID, ADVERT_SLOT_ID } from '#lib/constants.ts';

	// The last line of Google's code for a unit: it asks Google's script to fill the unit below,
	// at once or when the script has loaded
	onMount(() => {
		try {
			(window.adsbygoogle ??= []).push({});
		} catch (e: unknown) {
			// Google's script throws when it cannot place a unit. Thrown on from here, the error
			// would stop the rest of the page from starting. The page needs no advert to work,
			// so the error goes to the console and the box stays empty
			reportError(e);
		}
	});
</script>

<!-- One advert from Google AdSense. The <ins> is Google's code for a responsive unit, with its
     attributes as Google gives them: its script reads them, and sizes the unit itself.
     "horizontal" asks for a wide, short advert, and the last attribute keeps the unit to the width
     of the page's content on a phone. The box keeps room for the advert from the start, so that
     one that arrives late moves nothing. Google's script leaves the box alone only where that
     room is the height it gives the unit. Where it is not, the script takes the box's min-height
     away, and the footer moves -->
<div class="advert">
	<ins
		class="adsbygoogle"
		style="display:block"
		data-ad-client={ADSENSE_PUBLISHER_ID}
		data-ad-slot={ADVERT_SLOT_ID}
		data-ad-format="horizontal"
		data-full-width-responsive="false"
	></ins>
</div>

<style>
	.advert {
		min-height: var(--advert-height);
		margin-top: var(--space-7);
	}

	/* Google's own rule for a unit it has no advert for. Its script sets the attribute, so the
	   selector is global. The box keeps the room */
	.advert :global(ins.adsbygoogle[data-ad-status='unfilled']) {
		display: none !important;
	}

	/* From 1280px a calculator's form sits beside its results (app.css). The advert that follows
	   the two columns sits under the results and the help, never under the form. Where the form
	   is the taller column, the last thing in it is Calculate, and Google's rules keep an advert
	   away from a button. On the take-home page only the closed common salaries row comes
	   between the two, so the advert after it keeps to the same column */
	@media (min-width: 1280px) {
		:global(.calculator) + .advert,
		:global(.common-salaries) + .advert {
			margin-left: calc(var(--form-column) + var(--column-gap));
		}
	}
</style>
