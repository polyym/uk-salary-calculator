import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'e2e',
	testMatch: '**/*.e2e.ts',
	// A test.only left in by mistake must fail in CI, not skip every other test
	forbidOnly: Boolean(process.env.CI),
	// The built site, not the dev server, so that a prerender fault shows
	webServer: { command: 'npm run build && npm run preview', port: 4173 },
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'phone', use: { ...devices['Pixel 7'] } }
	]
});
