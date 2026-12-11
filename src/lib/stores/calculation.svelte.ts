import { tick } from 'svelte';

/**
 * Creates the state behind a calculator's results: the inputs of the last calculation that passed
 * its checks, from which the page derives every figure it shows.
 * @returns The inputs, undefined until a calculation passes, and the function that shows new ones
 */
export function createCalculation<T>() {
	let input: T | undefined = $state();

	/**
	 * Shows the results for new inputs and brings them into view, or clears them when a field has
	 * a message.
	 * @param next - The inputs, or undefined when a field has a message
	 * @param resultsArea - The element that holds the summary, the message and the results
	 */
	async function show(next: T | undefined, resultsArea: HTMLElement): Promise<void> {
		// Cleared first, so that the live region announces a repeated calculation as well
		input = undefined;
		if (next === undefined) {
			return;
		}
		await tick();
		input = next;
		// tick() waits until the results are on the page
		await tick();
		bringStartIntoView(resultsArea);
	}

	return {
		get input() {
			return input;
		},
		show
	};
}

/**
 * Scrolls the page so that the start of the results is in view, and leaves it still when the
 * start already is. The start is the area's first part with text: the summary, or the message in
 * its place.
 * @param resultsArea - The element that holds the summary, the message and the results
 */
function bringStartIntoView(resultsArea: HTMLElement): void {
	const start =
		[...resultsArea.children].find(({ textContent }) => textContent !== '') ?? resultsArea;
	const { top, bottom } = start.getBoundingClientRect();
	if (top >= 0 && bottom <= window.innerHeight) {
		return;
	}
	// Below the window, as on a phone where the results arrive under the form, 'nearest' scrolls
	// only as far as it must. Above it, as beside a form taller than the window, the results go to
	// the top: for results taller than the window, 'nearest' would line their end up with the foot
	// of the window, or leave them where they are if they cover it, and their start would stay above
	resultsArea.scrollIntoView({ block: top < 0 ? 'start' : 'nearest' });
}
