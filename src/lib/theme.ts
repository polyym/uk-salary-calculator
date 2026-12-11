import { THEME_STORAGE_KEY } from './constants.ts';

/** Names what the visitor picks: a theme, or 'system' to follow the device's setting. */
export type ThemeChoice = 'system' | 'light' | 'dark';

/**
 * Lists the choices with their names, in the order the switch shows them. The script in
 * src/app.html reads the same three values.
 */
export const THEME_CHOICES: readonly { choice: ThemeChoice; label: string }[] = [
	{ choice: 'system', label: 'System' },
	{ choice: 'light', label: 'Light' },
	{ choice: 'dark', label: 'Dark' }
];

/**
 * Reads the theme choice kept from an earlier visit.
 * @returns The choice, or 'system' when none is kept, the kept text is not a choice, or storage
 *   cannot be read
 */
export function readThemeChoice(): ThemeChoice {
	try {
		const stored = localStorage.getItem(THEME_STORAGE_KEY);
		return THEME_CHOICES.find(({ choice }) => choice === stored)?.choice ?? 'system';
	} catch {
		// localStorage throws where storage is blocked, as in some private modes
		return 'system';
	}
}

/** Keeps the theme choice for later visits. Does nothing if storage is unavailable. */
export function storeThemeChoice(choice: ThemeChoice): void {
	try {
		localStorage.setItem(THEME_STORAGE_KEY, choice);
	} catch {
		// Without storage the choice lasts until the page is left
	}
}

/**
 * Gives the theme a choice stands for.
 * @param isSystemDark - True when the device asks for a dark colour scheme
 */
export function themeFor(choice: ThemeChoice, isSystemDark: boolean): 'light' | 'dark' {
	if (choice === 'system') {
		return isSystemDark ? 'dark' : 'light';
	}
	return choice;
}
