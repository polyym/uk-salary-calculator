import { ADSENSE_PUBLISHER_ID } from '#lib/constants.ts';

export const prerender = true;

// Google's own number with the Trustworthy Accountability Group, the same in every site's file
const GOOGLE_CERTIFICATION_ID = 'f08c47fec0942fa0';

/**
 * Returns ads.txt, which names Google as the one seller of this site's advert space, under the
 * site's AdSense account. Google reads it to confirm who owns the site. The file gives the account
 * without the "ca-" that the number starts with elsewhere.
 */
export function GET(): Response {
	const sellerAccountId = ADSENSE_PUBLISHER_ID.replace('ca-', '');
	return new Response(`google.com, ${sellerAccountId}, DIRECT, ${GOOGLE_CERTIFICATION_ID}\n`, {
		headers: { 'Content-Type': 'text/plain' }
	});
}
