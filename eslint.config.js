import js from '@eslint/js';
import { defineConfig } from 'eslint/config';
import prettierConfig from 'eslint-config-prettier';
import svelte from 'eslint-plugin-svelte';
import unicorn from 'eslint-plugin-unicorn';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const outsideTsconfig = ['eslint.config.js', 'prettier.config.js'];

export default defineConfig(
	js.configs.recommended,
	tseslint.configs.strictTypeChecked,
	tseslint.configs.stylisticTypeChecked,
	svelte.configs.recommended,
	unicorn.configs.recommended,
	{
		languageOptions: {
			parserOptions: {
				projectService: { allowDefaultProject: outsideTsconfig },
				extraFileExtensions: ['.svelte']
			},
			globals: { ...globals.browser, ...globals.node }
		},
		rules: {
			'@typescript-eslint/no-floating-promises': 'error',
			'@typescript-eslint/require-await': 'error',
			'@typescript-eslint/consistent-type-imports': 'error',
			// A switch over a union names every member, so a default clause cannot
			// hide one that was forgotten, such as a new pay frequency
			'@typescript-eslint/switch-exhaustiveness-check': 'error',
			// TypeScript reports undefined names itself
			'no-undef': 'off',
			'unicorn/catch-error-name': ['error', { name: 'e' }],
			// Too noisy on standard short names (props, args, refs)
			'unicorn/name-replacements': 'off',
			'unicorn/filename-case': ['error', { case: 'kebabCase' }],
			// Documentation is written as JSDoc blocks, one-line ones included
			'unicorn/single-line-block-comment-style': 'off',
			'unicorn/no-asterisk-prefix-in-documentation-comments': 'off',
			// Individual symbols are imported by name
			'unicorn/import-style': 'off',
			// The DOM returns null
			'unicorn/no-null': 'off',
			// An element known by its id is looked up by its id
			'unicorn/prefer-query-selector': 'off',
			// Code that only runs in a browser says `window`
			'unicorn/prefer-global-this': 'off',
			// Guard clauses are written one to a line, each with its own reason
			'unicorn/prefer-ternary': 'off',
			'unicorn/prefer-combined-guards': 'off',
			'unicorn/prefer-simple-condition-first': 'off',
			// A fallback for one call that may fail is written with .catch()
			'unicorn/prefer-await': 'off',
			// Also fires on functions that report success and on SvelteKit's own `prerender`
			'unicorn/consistent-boolean-name': 'off'
		}
	},
	{
		files: ['**/*.svelte', '**/*.svelte.ts'],
		languageOptions: {
			parserOptions: {
				projectService: { allowDefaultProject: outsideTsconfig },
				extraFileExtensions: ['.svelte'],
				parser: tseslint.parser
			}
		},
		rules: {
			// Links are plain hrefs; resolve() adds nothing on a site with no base path
			'svelte/no-navigation-without-resolve': 'off',
			// A component's functions close over its state; there is no outer scope to move them to
			'unicorn/consistent-function-scoping': 'off',
			// A component's functions change the state its script declares at the top level
			'unicorn/no-top-level-assignment-in-function': 'off'
		}
	},
	{
		files: ['src/lib/components/**/*.svelte'],
		rules: {
			// SEO keeps its capitals
			'unicorn/filename-case': [
				'error',
				{ case: 'pascalCase', checkDirectories: false, ignore: ['^SEO[.]svelte$'] }
			]
		}
	},
	{
		// Places one fixed string from this app's own source, a page's structured data, which
		// src/lib/structured-data.ts builds and escapes
		files: ['src/lib/components/SEO.svelte'],
		rules: { 'svelte/no-at-html-tags': 'off' }
	},
	{
		// SvelteKit names route files itself
		files: ['src/routes/**'],
		rules: { 'unicorn/filename-case': 'off' }
	},
	{
		// Google's script takes its work from queues on window. The page makes a queue where
		// the script has not yet loaded, as Google's own code for a page does, and a browser
		// test stands in for the script
		files: ['src/lib/consent.ts', 'src/lib/components/AdUnit.svelte', 'e2e/adverts.e2e.ts'],
		rules: { 'unicorn/no-global-object-property-assignment': 'off' }
	},
	{
		files: ['**/*.test.ts'],
		rules: {
			// Tests routinely use throwaway promises
			'@typescript-eslint/no-floating-promises': 'off',
			// An expectation reads best with the awaited call inside it
			'unicorn/no-await-expression-member': 'off'
		}
	},
	prettierConfig,
	{
		// Braces on every branch and loop. Set after the Prettier preset, which
		// switches the rule off; in this form it does not clash with Prettier.
		rules: { curly: ['error', 'all'] }
	},
	{ ignores: ['build/', '.svelte-kit/', 'node_modules/', '.netlify/', 'static/'] }
);
