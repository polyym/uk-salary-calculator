interface Tool {
	readonly href: string;
	/** The short name the nav shows */
	readonly label: string;
	/** The page's heading */
	readonly title: string;
	/** What the calculator works out, in one sentence */
	readonly summary: string;
}

/** Lists the calculators, in the order the nav, the home page and the sitemap show them. */
export const TOOLS: readonly Tool[] = [
	{
		href: '/take-home',
		label: 'Take-home',
		title: 'Take-home pay calculator',
		summary: 'Work out your take-home pay from a yearly salary.'
	},
	{
		href: '/hourly',
		label: 'Hourly',
		title: 'Hourly wage calculator',
		summary: 'Work out your take-home pay from an hourly rate and the hours you work each week.'
	},
	{
		href: '/required-salary',
		label: 'Target',
		title: 'Required salary calculator',
		summary: 'Find the yearly salary that gives the monthly take-home pay you want.'
	},
	{
		href: '/two-jobs',
		label: 'Two jobs',
		title: 'Two jobs tax calculator',
		summary:
			'Work out take-home pay from two jobs, or a job and a pension, each with its own tax code.'
	},
	{
		href: '/year-comparison',
		label: 'Years',
		title: 'Compare take-home pay between tax years',
		summary: 'Compare take-home pay on the same salary in two tax years.'
	}
];

/**
 * Lists the pages that show an advert and load Google's script for it: the home page and the
 * calculators. Google's rules keep adverts off a page with little content, such as the error
 * page, and keep its script off the Privacy page.
 */
export const ADVERT_PATHS: readonly string[] = ['/', ...TOOLS.map(({ href }) => href)];
