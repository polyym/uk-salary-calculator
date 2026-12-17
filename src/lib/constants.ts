import type { AmountPeriod, PayFrequency } from './tax-years.ts';

export const SITE_NAME = 'UK salary calculator';

/** The site's public address, with no slash at the end */
export const SITE_URL = 'https://uksalarycalculator.tax';

export const REPOSITORY_URL = 'https://github.com/polyym/uk-salary-calculator';

/** Names who makes and runs the site, as the footer and the meta tag in src/app.html do. */
export const SITE_AUTHOR = 'polyym';

/**
 * Gives the address for a question about the site or about privacy. It is public: the Contact
 * and Privacy pages print it.
 */
export const CONTACT_EMAIL = 'hello@uksalarycalculator.tax';

/**
 * Gives the day the Terms page last changed, as the page shows it. Change it with every edit
 * that changes what the page means, and leave it for one that only corrects a word.
 */
export const TERMS_UPDATED_DATE = '17 December 2026';

/**
 * Gives the day the Privacy page last changed, as the page shows it. Change it with every edit
 * that changes what the page means, and leave it for one that only corrects a word. It is apart
 * from the Terms page's date, since either page can change without the other.
 */
export const PRIVACY_UPDATED_DATE = '17 December 2026';

/**
 * Names the site's Google AdSense account. It is public: the root layout writes it into every
 * page's head and /ads.txt serves it, so that Google can confirm who owns the site, and the
 * advert script's address and each advert carry it.
 */
export const ADSENSE_PUBLISHER_ID = 'ca-pub-7575397764645271';

/** Google's advert script, which also delivers Google's consent message. */
export const ADSENSE_SCRIPT_URL = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_PUBLISHER_ID}`;

/**
 * Names the one ad unit, the advert at the end of a page. AdSense gives the number once the
 * unit is made: Ads, By ad unit, the digits after data-ad-slot in the unit's code. It is public.
 * An empty value fails a test in constants.test.ts, so that the site cannot pass its checks
 * without the number.
 */
export const ADVERT_SLOT_ID = '7803678134';

/**
 * Names the localStorage entry that keeps the visitor's theme choice. The script in src/app.html
 * reads the same entry before the page is drawn, so the name is written there as well.
 */
export const THEME_STORAGE_KEY = 'theme';

/**
 * Keeps the address of a downloaded file alive for a second after the click that saves it:
 * Safari can drop a file whose address is revoked at once.
 */
export const DOWNLOAD_REVOKE_DELAY_MS = 1000;

export const PENCE_PER_POUND = 100;

/** Represents a rate of 100% in basis points: every rate is divided by it once. */
export const FULL_RATE_BP = 10_000;

/**
 * Sets the step that a share of gross pay is rounded to: a tenth of 1%, so that a share reads as
 * 79.8%. The app's own choice.
 */
export const SHARE_STEP_BP = 10;

/**
 * Caps the amount the form accepts at £10,000,000.00, so every product stays exact. The
 * payroll holds a year's salary, overtime and bonus together to it as well.
 */
export const MAX_GROSS_PENCE = 1_000_000_000;

/**
 * Gives the overriding limit: income tax on one payday takes no more than 50% of that payday's
 * pay for income tax, whatever the code (regulation 2 of the Income Tax (Pay As You Earn)
 * Regulations 2003, and Maxrate in Appendix A of HMRC's Specification for PAYE Tax Table
 * Routines v24.0). It is set by law, not each April.
 */
export const OVERRIDING_LIMIT_BP = 5000;

/**
 * Counts the ten-thousandths of a pound in a penny. HMRC's PAYE tax routine keeps band
 * limits and the tax at them to four decimal places of a pound, so that routine alone
 * holds them in these units.
 */
export const PAYE_UNITS_PER_PENNY = 100;

/**
 * Matches pounds as people type them: an optional £, commas grouping thousands
 * and up to two decimal places. 32000, £32,000 and 2,500.50 match; 1e3, 0x10
 * and 1,2,3 do not.
 */
export const POUNDS_TEXT_PATTERN = /^£?(\d{1,3}(,\d{3})*|\d+)(\.\d{1,2})?$/;

/**
 * Matches a plain number with up to two decimal places, as a percentage, hours or a multiple
 * of pay is typed: 5, 5.25 and 0.01 match; 5.255, .5, 1e2, -1 and 5% do not.
 */
export const DECIMAL_TEXT_PATTERN = /^\d+(\.\d{1,2})?$/;

/**
 * Matches a tax code with no letter after its number, once spaces are gone and letters are
 * capitals: an optional C or S, digits, then an optional W1, M1 or X. 1257, C1257M1 and S1257
 * match; 1257L and K475 do not.
 */
export const NUMBER_ONLY_PATTERN = /^[CS]?\d+(?:W1|M1|X)?$/;

/**
 * Scales a number typed with up to two decimal places to whole hundredths: a percentage of 5.25
 * to 525, which is also its rate in basis points, 37.5 hours to 3,750 and 1.5 times pay to 150.
 */
export const HUNDREDTHS_PER_WHOLE = 100;

/**
 * The app takes every year to have 52 weeks, both to share a salary out by the hour and to make
 * a year of pay by the hour. Regulation 22(2) of the National Minimum Wage Regulations 2015
 * shares a year's hours out by week in the same way.
 */
export const WEEKS_PER_YEAR = 52;

export const MONTHS_PER_YEAR = 12;

/**
 * Lists the yearly salaries, from £20,000 to £100,000, in the take-home page's table of common
 * salaries. The app's own choice.
 */
export const COMMON_SALARIES_PENCE: readonly number[] = [
	2_000_000, 2_500_000, 3_000_000, 3_500_000, 4_000_000, 5_000_000, 7_500_000, 10_000_000
];

/** Starts the form at 37.5 hours a week, the app's own choice. */
export const DEFAULT_HOURS_PER_WEEK_HUNDREDTHS = 3750;

/** Caps the hours a week the form accepts at 168, every hour of a week. */
export const MAX_HOURS_PER_WEEK_HUNDREDTHS = 16_800;

/** Caps the overtime hours a month the form accepts at 744, every hour of a 31-day month. */
export const MAX_OVERTIME_HOURS_PER_MONTH_HUNDREDTHS = 74_400;

/** Caps an overtime rate at 10 times hourly pay, the app's own choice. */
export const MAX_OVERTIME_MULTIPLE_HUNDREDTHS = 1000;

/**
 * Gives each overtime rate the form offers its starting multiple of hourly pay: 1.5 times, then
 * 2 times. The app's own choice of two rates.
 */
export const DEFAULT_OVERTIME_MULTIPLES_HUNDREDTHS: readonly number[] = [150, 200];

/**
 * Gives the latest date the payday field accepts, as YYYY-MM-DD: the last date with a
 * four-digit year, the only form of date the payday module reads.
 */
export const LATEST_PAYDAY_DATE = '9999-12-31';

/** Counts the characters in a date written as YYYY-MM-DD. */
export const ISO_DATE_LENGTH = 10;

/** Counts the paydays in a tax year at each pay frequency, leaving out any extra payday. */
export const PAYDAYS_PER_YEAR: Readonly<Record<PayFrequency, number>> = {
	weekly: 52,
	'two-weekly': 26,
	'four-weekly': 13,
	monthly: 12
};

/**
 * Counts how often an amount stated for each period comes in a year, such as a fixed
 * pension amount stated for a month. A year has 52 weeks here, as it has for the paydays.
 */
export const PERIODS_PER_YEAR: Readonly<Record<AmountPeriod, number>> = {
	yearly: 1,
	...PAYDAYS_PER_YEAR
};

export const PAY_CYCLE_DAYS: Readonly<Record<Exclude<PayFrequency, 'monthly'>, number>> = {
	weekly: 7,
	'two-weekly': 14,
	'four-weekly': 28
};

/** Falls one or two days short of a tax year. */
export const DAYS_IN_52_WEEKS = 364;

/**
 * Counts the days worked in a week, which the daily column divides a week's figures by: 5, the
 * app's own choice, since it has no field for it. PAYE has no daily pay period, and NI on pay at
 * intervals of less than a week uses a weekly earnings period (CWG2 2026 to 2027 paragraph 1.7),
 * so the daily figure is for display only.
 */
export const DAYS_WORKED_PER_WEEK = 5;

/** Gives the month of 6 April, counting January as 1. */
export const TAX_YEAR_START_MONTH = 4;

export const TAX_YEAR_START_DAY = 6;

/** Counts the milliseconds in a day, which JavaScript's dates give every day in UTC. */
export const MS_PER_DAY = 86_400_000;

export const TAX_TABLE_WEEKS = 52;

export const TAX_TABLE_MONTHS = 12;

/** Gives the yearly allowance that each unit of a tax code number stands for. */
export const TAX_CODE_UNIT_PENCE = 1000;

/**
 * Gives the £9 that free pay adds to a code number's pounds, so that it reaches the top
 * of the range the number stands for: 1257 stands for £12,570 to £12,579, and 1 for £1 to £19.
 */
export const TAX_CODE_RANGE_TOP_PENCE = 900;

/** Splits a tax code number into blocks of 500 for free pay, leaving a remainder of 1 to 500. */
export const TAX_CODE_BLOCK_SIZE = 500;

/**
 * Gives the free pay for one table week of a block of 500 code units, which carries no
 * £9: £5,000 ÷ 52 = £96.153…, rounded up to £96.16 as paragraph 4.3.1c of HMRC's
 * Specification for PAYE Tax Table Routines v24.0 sets out, not to the nearest penny.
 */
export const WEEKLY_FREE_PAY_BLOCK_PENCE = 9616;

/**
 * Gives the free pay for one table month of a block of 500 code units, which carries no
 * £9: £5,000 ÷ 12 = £416.666…, rounded up to £416.67 as paragraph 4.3.1c of HMRC's
 * Specification for PAYE Tax Table Routines v24.0 sets out.
 */
export const MONTHLY_FREE_PAY_BLOCK_PENCE = 41_667;

/**
 * Gives the place of the basic rate among a year's Scottish bands, counting the lowest band as
 * 0: the starter rate sits below it. Appendix B of HMRC's Specification for PAYE Tax Table
 * Routines v24.0 gives it as G1 = 2, counting from 1, in every year offered. Outside Scotland
 * the basic rate is the lowest band.
 */
export const SCOTTISH_BASIC_RATE_BAND_INDEX = 1;

export const TENTHS_PER_PENNY = 10;

/**
 * Marks the tenth of a penny from which HMRC rounds National Insurance up: 6 or more
 * rounds up and 5 or less down, as section 4.2 of HMRC's NI guidance for software
 * developers sets out.
 */
export const NATIONAL_INSURANCE_ROUND_UP_FROM_TENTH = 6;

/**
 * Gives the most that one payday's tax and NI roundings together can take from a year's
 * take-home pay as the salary rises. Tax cuts taxable pay to date to whole pounds and takes at
 * most half of it, and NI rounds to the penny (paragraphs 4.4.4 and 4.5.2 and Appendix A of
 * HMRC's Specification for PAYE Tax Table Routines v24.0; section 4.2 of HMRC's NI guidance for
 * software developers 2026 to 2027). A part of the required salary search's largest fall, which
 * is the app's own bound.
 */
export const PAYDAY_ROUNDING_FALL_PENCE = 100;

/**
 * Gives the most that one loan on one payday can take from a year's take-home pay as the salary
 * rises, since payroll cuts each loan's repayment down to whole pounds (section 3 of HMRC's
 * "Collection of student loans from 6 April 2026"). A part of the required salary search's
 * largest fall, which is the app's own bound.
 */
export const LOAN_ROUNDING_FALL_PENCE = 100;

/**
 * Gives the most that one step of a built tax code can take from a year's take-home pay. Each
 * code number stands for £10 of allowance and code 1 for £19 (paragraph 4.3.1b of HMRC's
 * Specification for PAYE Tax Table Routines v24.0), and tax takes no more than half of it, so a
 * step costs less than £10. A part of the required salary search's largest fall, which is the
 * app's own bound.
 */
export const CODE_STEP_FALL_PENCE = 1000;

/**
 * Counts the units in a whole that the required salary search holds its smallest gain in, the
 * take-home pay that each £1 of salary adds at the least: hundred-millionths, so that a product
 * of two rates in basis points, such as 23% of the pay left after a 5.25% salary sacrifice, is a
 * whole number of them.
 */
export const GAIN_UNITS_PER_WHOLE = FULL_RATE_BP * FULL_RATE_BP;

/**
 * Caps the whole pounds that the required salary search scans below the salary its bisection
 * finds, so that the page answers in about a second at most. The search runs a payroll year at
 * every pound of the scan, and the slowest years to run are weekly ones with Plan 2, the
 * postgraduate loan and a pension. With no pension, or a fixed amount, the scan is never wider
 * than £1,510 (weekly in Scotland, with both loans and a fixed amount under relief at source), so
 * only a pension percentage can pass the cap. The app's own limit, set by timing the built page in
 * a desktop browser on a recent desktop computer, from the Calculate click until the answer or the
 * message shows, each search the first on a freshly loaded page, with weekly pay, Plan 2 and the
 * postgraduate loan. With a personal pension of 26.66%, a scan £97,361 wide took 0.62 to
 * 0.93 seconds over 17 runs, both for a target of £10,000 a month and for one that no salary
 * meets, which scans down from the cap. Scans £96,232 to £98,810 wide under salary sacrifice of
 * 99.25%, net pay of 57.08% and code K475 with relief at source of 33.54% took 0.61 to 0.95
 * seconds. At 26.72%, £122,059 wide, the search took 0.76 to 1.04 seconds, and at 26.76%,
 * £146,903 wide, 1.04 to 1.14 seconds, over eight runs each. So 100,000 is the largest round
 * number that stays under about a second. A phone is slower, and has not been timed.
 */
export const MAX_REQUIRED_SALARY_SCAN_POUNDS = 100_000;
