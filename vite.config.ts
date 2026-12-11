import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// A commit's full hash in hexadecimal: forty characters, or sixty-four in a repository that
// names its commits with SHA-256, as this one does
const COMMIT_PATTERN = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/;

// The two of Svelte's accessibility checks that are wrong for a table the styles can lay out as a
// list, each with the files it is wrong for
const WRONG_TABLE_WARNINGS = new Map([
	['a11y_no_noninteractive_tabindex', ['ResultsTable.svelte']],
	['a11y_no_redundant_roles', ['ResultsTable.svelte', 'DownloadCsv.svelte']]
]);

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				// Runes mode for the project's own files, not for libraries
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
				// The results table can scroll sideways in a region with tabindex="0", so that the
				// keyboard can scroll it (WCAG 2.1.1, and axe's scrollable-region-focusable), and
				// Svelte's check counts a region as an element that should not take focus. Its parts
				// also state the roles they have by default, which Svelte's check calls redundant:
				// on a phone the styles take them out of table layout, where Safari has stopped
				// treating such parts as a table. Chromium keeps the table without the roles. The
				// table of the download's columns states its parts' roles for the same reason
				warningFilter: (warning) =>
					WRONG_TABLE_WARNINGS.get(warning.code)?.some(
						(file) => warning.filename?.endsWith(file) === true
					) !== true
			},
			// Every page is built ahead of time, so the site is files only. Netlify
			// serves 404.html, with a 404 status, wherever no file answers.
			adapter: adapter({ fallback: '404.html' }),
			// /_app/version.json then names the commit, so the live site shows which
			// push it serves. With no commit, SvelteKit names the build after the time
			version: { name: readCommit() }
		})
	]
});

/**
 * Reads the commit this build is made from. Netlify's build sets COMMIT_REF and
 * GitHub Actions sets GITHUB_SHA; a build on someone's own machine has neither.
 * @returns The commit's full hash, or undefined if none was given
 */
function readCommit(): string | undefined {
	const sha = process.env.GITHUB_SHA ?? process.env.COMMIT_REF ?? '';
	return COMMIT_PATTERN.test(sha) ? sha : undefined;
}
