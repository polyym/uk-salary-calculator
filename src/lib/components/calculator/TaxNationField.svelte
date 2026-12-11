<script lang="ts">
	let {
		isScottish = $bindable()
	}: {
		/** True while Scotland is chosen */
		isScottish: boolean;
	} = $props();
</script>

<!-- One on a page, the two jobs page included, so the ids and the group's name need no prefix -->
<fieldset class="field" aria-describedby="tax-nation-hint">
	<legend>Where you pay income tax</legend>
	<p class="hint" id="tax-nation-hint">
		This depends on where you live, not where your employer is. If you have more than one home, it
		is where your main home is.
	</p>
	<div class="choices stack">
		<label class="choice">
			<input type="radio" name="tax-nation" value={false} bind:group={isScottish} />
			England, Wales or Northern Ireland
		</label>
		<label class="choice">
			<input type="radio" name="tax-nation" value={true} bind:group={isScottish} />
			Scotland
		</label>
	</div>
</fieldset>
