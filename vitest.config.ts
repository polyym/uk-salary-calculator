import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: {
		include: ['src/**/*.test.ts'],
		// Every test runs in London, an hour ahead of UTC on 6 April, and in New York,
		// four hours behind, whatever the machine's own zone, so that code mixing UTC
		// and local time fails in one or the other
		projects: [
			{ test: { name: 'london', env: { TZ: 'Europe/London' } } },
			{ test: { name: 'new-york', env: { TZ: 'America/New_York' } } }
		]
	}
});
