# uk-salary-calculator

Five UK take-home pay calculators and three guides to what a payslip shows, built with SvelteKit as a static site. It is live at https://uksalarycalculator.tax.

The site existed before this repository: it was developed in a private repository, since deleted, and was never hosted publicly. This repository starts from the site as it stood at its first public release, without that history.

## What it does

Each calculator works out a tax year of payslips as a payroll would make them, in 2024 to 2025, 2025 to 2026 or 2026 to 2027. It shows income tax, National Insurance, student loans, pension and take-home pay, and sets the tax the payslips take against the tax owed for the year. Pay can be weekly, two-weekly, four-weekly or monthly.

Income tax uses the rates of the place chosen under "Where you pay income tax": Scotland, or England, Wales and Northern Ireland. A tax code that is typed in must agree with that choice: a code starting with S needs Scotland, and with Scotland chosen every code starts with S but NT and the emergency code, such as 1257L M1. The emergency code has no S anywhere in the UK, so with Scotland chosen its payslips take tax at the rates for England, Wales and Northern Ireland, while the tax owed for the year is at the Scottish rates.

The home page, `/`, lists the five calculators and the guides. The nav at the top of every page links home and to each calculator:

- Take-home, `/take-home`: take-home pay from a yearly salary, and a table of take-home pay at common salaries.
- Hourly, `/hourly`: take-home pay from an hourly rate and the hours worked each week, the same every week.
- Target, `/required-salary`: the lowest yearly salary whose take-home pay for the year is at least 12 times a monthly amount.
- Two jobs, `/two-jobs`: take-home pay from two jobs, or a job and a pension, each with its own tax code, and from both together.
- Years, `/year-comparison`: take-home pay on one salary in two tax years, and the change between them.

Under its results every calculator has a Download as CSV button. The file has one row for each payday of the tax year, for a spreadsheet or a data tool, and the browser makes it: nothing is sent. Two jobs puts both jobs in one file and Years both tax years. Every file has the same columns in the same order, named in lower case with underscores, such as `take_home_pay`. `PAYSLIPS_CSV_COLUMNS` in `src/lib/calculators/payslips-csv.ts` defines them once, for the file and for "What the file contains" under the button, which lists them with the file's format.

Every calculator takes a tax code, student loans and a pension, and works out the tax code when that field is blank. Every calculator but Target also takes a bonus and overtime, and on weekly, two-weekly or four-weekly pay the date of a payday, which shows whether the year has an extra payday.

It does not cover a tax code that HMRC changes part way through the year. Years pays a bonus only with an ordinary payday. The section "How the figures are worked out" on each calculator gives its rules, the year's income tax rates and what else it leaves out.

The guides are prose with worked examples: `/guides` lists them, and they explain tax codes, Scottish income tax and student loan repayments. Every figure in a guide comes from the tax year's data or from the calculators' own code, through the modules in `src/lib/guides`, when the site is built, so a guide cannot disagree with a calculator and follows a new tax year.

The footer of every page links to `/guides`, to `/about`, which gives the sources of the figures, to `/contact`, which says how to ask a question or report a fault, to `/privacy` and to `/terms`, the terms for using the site. `CONTACT_EMAIL` in `src/lib/constants.ts` holds the address the Contact and Privacy pages give. The Privacy and Terms pages each show the date they last changed, from `PRIVACY_UPDATED_DATE` and `TERMS_UPDATED_DATE` in the same file: change a date with any edit that changes what its page means. The site's own code sends nothing a visitor enters anywhere, and the only thing it keeps in the browser is the theme choice. Google's advert script, described below, is not the site's code.

The site is meant to be found: `robots.txt` allows every page, `/sitemap.xml` lists them, and each page has a canonical address and a description, and the home page, each calculator and each guide have structured data. `SITE_URL` in `src/lib/constants.ts` holds the address they are built from. Netlify also serves the site at https://uk-salary-calculator.netlify.app, and a rule in `netlify.toml` redirects that address to the same page on the real one.

The home page and the five calculators each end with one advert from Google AdSense, which pays for the site. Those six pages load Google's script, which also shows Google's consent message to visitors in the UK, the European Economic Area and Switzerland, and their footer has a Cookie settings button that opens the message again. `ADVERT_PATHS` in `src/lib/tools.ts` lists the six. About, Contact, the guides, Privacy, Terms and the error page have no advert and ask for nothing from Google. Google's rules keep adverts off an error page and its script off the page its consent message links to, so every link to the Privacy page, and every link on it, loads a new document. The other pages do not: reached from a page with an advert, they stay in that page's document, which still holds Google's script.

This is the one exception to the project's rule of no third-party trackers, and it is the owner's decision. The content policy in `netlify.toml` is looser for it, and the comment there says what the policy no longer covers. The Privacy page says what Google's script stores and sends.

`ADSENSE_PUBLISHER_ID` and `ADVERT_SLOT_ID` in `src/lib/constants.ts` hold the AdSense account number and the number of the one ad unit. So that Google can confirm who owns the site, every page carries the account number in a meta tag, and `/ads.txt` names Google as the seller of the site's advert space under the same account.

The design is called Civic, with a light and a dark theme and a switch between them. The comment at the top of `src/app.css` records its decisions.

## Running it locally

It needs Node 26, the version in `.nvmrc`.

```sh
npm ci
npm run dev
```

Then open http://localhost:5173.

### Checks

```sh
npm run format:check
npm run lint
npm run check
npm test
npm run build
npm run test:e2e
```

The browser tests build the site and run it in Chromium, at a desktop size and a phone size. Install that browser once on each machine with `npx playwright install chromium`. They answer the request for Google's script with an empty one, so they run without a network and never call Google. They check what the site asks of Google and not what Google does: an advert, the consent message and its cookies show only on the live site.

`npm run format` and `npm run lint:fix` correct what they can. The Tests workflow runs the unit tests, the type check, lint, the formatting check, the build and the browser tests on every push and pull request to `main`. The zizmor workflow checks the workflows themselves on the same pushes and pull requests; with zizmor installed, `zizmor .` runs that check on your own machine.

## Deploying

Netlify builds and deploys each push to `main`, with the settings in `netlify.toml`, and builds a preview of each pull request. The Tests and zizmor workflows report on each push but cannot stop a deploy; only a failed build does. Run every check above before pushing.

`/_app/version.json` on the live site names the commit it was built from.

To put an earlier deploy back live, open the project's Deploys list on Netlify, choose that deploy and press Publish deploy. The switch is instant, with no rebuild.

## Environment variables

None.
