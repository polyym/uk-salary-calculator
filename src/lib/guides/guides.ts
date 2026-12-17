interface Guide {
	readonly href: string;
	/** The page's heading */
	readonly title: string;
	/** What the guide explains, in one sentence */
	readonly summary: string;
}

/** Names the page that lists the guides. */
export const GUIDES_PATH = '/guides';

export const TAX_CODES_GUIDE: Guide = {
	href: `${GUIDES_PATH}/tax-codes`,
	title: 'What your tax code means',
	summary:
		'What the number and the letters in a tax code stand for, how emergency, K and second job codes change a payslip, and how to check your code with HMRC.'
};

export const SCOTTISH_INCOME_TAX_GUIDE: Guide = {
	href: `${GUIDES_PATH}/scottish-income-tax`,
	title: 'Scottish income tax explained',
	summary:
		'Who pays Scottish income tax, its rates and bands, and how take-home pay compares with the same salary elsewhere in the UK.'
};

export const STUDENT_LOANS_GUIDE: Guide = {
	href: `${GUIDES_PATH}/student-loan-repayments`,
	title: 'How student loan repayments come out of your pay',
	summary:
		'The repayment plans and their thresholds, how payroll works out each repayment, and what a bonus, a second loan or a second job changes.'
};

/** Lists the guides, in the order the guides page, the home page and the sitemap show them. */
export const GUIDES: readonly Guide[] = [
	TAX_CODES_GUIDE,
	SCOTTISH_INCOME_TAX_GUIDE,
	STUDENT_LOANS_GUIDE
];
