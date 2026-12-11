import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { THEME_STORAGE_KEY } from './constants.ts';
import { must } from './testing.ts';
import { readThemeChoice, storeThemeChoice, THEME_CHOICES, themeFor } from './theme.ts';

const APP_HTML = readFileSync(new URL('../app.html', import.meta.url), 'utf8');
const APP_CSS = readFileSync(new URL('../app.css', import.meta.url), 'utf8');

// The one script in app.html: the text between its tags
const HEAD_SCRIPT = must(/<script>(?<code>[\s\S]*?)<\/script>/.exec(APP_HTML)?.groups).code;

const DEVICE_SETTINGS = [false, true];

/** Stands in for localStorage with a store that starts with the given entries. */
function stubStorage(entries: Record<string, string>): Map<string, string> {
	const store = new Map(Object.entries(entries));
	vi.stubGlobal('localStorage', {
		getItem: (key: string) => store.get(key) ?? null,
		setItem: (key: string, value: string) => {
			store.set(key, value);
		}
	});
	return store;
}

/** Stands in for localStorage where storage is blocked: every call throws. */
function stubBlockedStorage(): void {
	vi.stubGlobal('localStorage', { getItem: refuseStorage, setItem: refuseStorage });
}

function refuseStorage(): never {
	throw new Error('Storage is blocked');
}

/**
 * Runs the script in app.html as a browser does before the page is drawn, with stand-ins for
 * the three things it reads and writes.
 * @param readStored - Stands in for reading the kept choice from localStorage
 * @returns The theme the script set on <html> as data-theme
 */
function themeSetByHeadScript(
	readStored: () => string | null,
	isSystemDark: boolean
): string | undefined {
	const dataset: { theme?: string } = {};
	runInNewContext(HEAD_SCRIPT, {
		localStorage: {
			getItem: (key: string) => (key === THEME_STORAGE_KEY ? readStored() : null)
		},
		matchMedia: (query: string) => ({
			matches: query === '(prefers-color-scheme: dark)' && isSystemDark
		}),
		document: { documentElement: { dataset } }
	});
	return dataset.theme;
}

/**
 * Gives the declarations of the first rule in app.css under a selector, one to a line with its
 * indent taken off, so that the same rule at two depths compares equal.
 */
function declarationsOf(selector: string): string[] {
	const start = APP_CSS.indexOf(`${selector} {`);
	expect(start).toBeGreaterThan(-1);
	return APP_CSS.slice(start, APP_CSS.indexOf('}', start))
		.split('\n')
		.slice(1)
		.map((line) => line.trim())
		.filter((line) => line !== '');
}

/** Gives the value of --page in the first rule in app.css under a selector, such as #ffffff. */
function pageColourOf(selector: string): string {
	const declaration = must(declarationsOf(selector).find((line) => line.startsWith('--page:')));
	return declaration.slice('--page:'.length, -1).trim();
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe('readThemeChoice', () => {
	it.for(['system', 'light', 'dark'])('should give the kept choice %s', (choice) => {
		stubStorage({ [THEME_STORAGE_KEY]: choice });

		expect(readThemeChoice()).toBe(choice);
	});

	it('should give system when nothing is kept', () => {
		stubStorage({});

		expect(readThemeChoice()).toBe('system');
	});

	it('should give system when the kept text is not a choice', () => {
		stubStorage({ [THEME_STORAGE_KEY]: 'Dark' });

		expect(readThemeChoice()).toBe('system');
	});

	it('should give system when storage is blocked', () => {
		stubBlockedStorage();

		expect(readThemeChoice()).toBe('system');
	});
});

describe('storeThemeChoice', () => {
	it('should keep the choice under the theme key', () => {
		const store = stubStorage({});

		storeThemeChoice('dark');

		expect(store.get(THEME_STORAGE_KEY)).toBe('dark');
	});

	it('should do nothing when storage is blocked', () => {
		stubBlockedStorage();

		expect(() => {
			storeThemeChoice('dark');
		}).not.toThrow();
	});
});

describe('themeFor', () => {
	it('should follow a dark device while the choice is system', () => {
		expect(themeFor('system', true)).toBe('dark');
	});

	it('should follow a light device while the choice is system', () => {
		expect(themeFor('system', false)).toBe('light');
	});

	it('should keep a light choice on a dark device', () => {
		expect(themeFor('light', true)).toBe('light');
	});

	it('should keep a dark choice on a light device', () => {
		expect(themeFor('dark', false)).toBe('dark');
	});
});

// The script in src/app.html sets the theme before the store has started, so it has to read the
// same entry and reach the same theme as the store does
describe('the script in app.html', () => {
	it.for(
		THEME_CHOICES.flatMap(({ choice }) =>
			DEVICE_SETTINGS.map((isSystemDark) => ({ choice, isSystemDark }))
		)
	)(
		'should set the theme the store sets for a kept choice of $choice, dark setting $isSystemDark',
		({ choice, isSystemDark }) => {
			expect(themeSetByHeadScript(() => choice, isSystemDark)).toBe(themeFor(choice, isSystemDark));
		}
	);

	it.for(DEVICE_SETTINGS)(
		'should follow the device when nothing is kept: dark setting %s',
		(isSystemDark) => {
			expect(themeSetByHeadScript(() => null, isSystemDark)).toBe(themeFor('system', isSystemDark));
		}
	);

	it.for(DEVICE_SETTINGS)(
		'should follow the device when storage is blocked: dark setting %s',
		(isSystemDark) => {
			expect(themeSetByHeadScript(refuseStorage, isSystemDark)).toBe(
				themeFor('system', isSystemDark)
			);
		}
	);
});

describe('the theme colours in app.html and app.css', () => {
	// The browser's own bar takes the page's colour, which the two theme-color metas repeat
	it.for([
		{ scheme: 'light', selector: ':root' },
		{ scheme: 'dark', selector: ":root[data-theme='dark']" }
	])(
		'should give the $scheme theme-color meta the page colour of that theme',
		({ scheme, selector }) => {
			expect(APP_HTML).toContain(
				`<meta name="theme-color" media="(prefers-color-scheme: ${scheme})" content="${pageColourOf(selector)}" />`
			);
		}
	);

	// With scripts off nothing sets data-theme, so a dark device takes its tokens from a second
	// rule, which CSS cannot merge with the first
	it('should give a dark device with scripts off the tokens of the dark theme', () => {
		expect(declarationsOf(':root:not([data-theme])')).toEqual(
			declarationsOf(":root[data-theme='dark']")
		);
	});
});
