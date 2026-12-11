import { MediaQuery } from 'svelte/reactivity';
import { readThemeChoice, storeThemeChoice, themeFor, type ThemeChoice } from '#lib/theme.ts';

let choice: ThemeChoice = $state('system');
const isSystemDark = new MediaQuery('prefers-color-scheme: dark');

/** Holds the visitor's theme choice: 'system' until `watchTheme` has read a kept one. */
export const theme = {
	get choice() {
		return choice;
	}
};

/** Changes the theme to a choice and keeps it for later visits. */
export function chooseTheme(next: ThemeChoice): void {
	choice = next;
	storeThemeChoice(next);
}

/**
 * Takes up the kept choice, and from then on sets the page's theme whenever the choice changes,
 * or the device's setting does while the choice is 'system'. The theme goes on <html> as
 * data-theme, which the script in src/app.html has already set once before the page was drawn.
 * The theme-color metas in src/app.html take the theme's page colour, so that the browser's own
 * bar matches a theme the device did not ask for. It runs an effect of its own, so it can be
 * called from `onMount`.
 * @returns The function that stops it
 */
export function watchTheme(): () => void {
	choice = readThemeChoice();
	return $effect.root(() => {
		$effect(() => {
			const root = document.documentElement;
			root.dataset.theme = themeFor(choice, isSystemDark.current);
			const pageColour = getComputedStyle(root).getPropertyValue('--page');
			for (const meta of document.querySelectorAll('meta[name="theme-color"]')) {
				meta.setAttribute('content', pageColour);
			}
		});
	});
}
