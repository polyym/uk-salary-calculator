import { SITE_URL } from '#lib/constants.ts';
import { GUIDES, GUIDES_PATH } from '#lib/guides/guides.ts';
import { TOOLS } from '#lib/tools.ts';

export const prerender = true;

const PATHS = [
	'/',
	...TOOLS.map(({ href }) => href),
	GUIDES_PATH,
	...GUIDES.map(({ href }) => href),
	'/about',
	'/contact',
	'/privacy',
	'/terms'
];

/**
 * Returns sitemap.xml, which lists every page by its canonical address. It gives no dates:
 * the only one to hand is the time of the build, which is not when a page last changed.
 */
export function GET(): Response {
	const urls = PATHS.map((path) => `\t<url>\n\t\t<loc>${SITE_URL}${path}</loc>\n\t</url>`);
	const sitemap = [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
		...urls,
		'</urlset>',
		''
	].join('\n');
	return new Response(sitemap, { headers: { 'Content-Type': 'application/xml' } });
}
