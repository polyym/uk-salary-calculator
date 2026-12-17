import type { Result } from '#lib/result.ts';
import type { PayFrequency, StudentLoanFigures, TaxYear } from '#lib/tax-years.ts';
import type { Bonus } from './bonus.ts';
import type { Overtime, OvertimeChoice } from './overtime.ts';
import type { ExtraPayday, PayCalendar } from './paydays.ts';
import type { Pension } from './pension.ts';
import type { StudentLoans } from './student-loans.ts';
import { MAX_GROSS_PENCE, PAYDAYS_PER_YEAR } from '#lib/constants.ts';
import {
	payCapMessage,
	PENSION_OVER_PAY_MESSAGE,
	PENSION_OVER_TAKE_HOME_MESSAGE
} from '#lib/errors.ts';
import { formatPence, splitYearlyPayPence } from '#lib/money.ts';
import { incomeTaxBands } from '#lib/tax-years.ts';
import {
	isExtraPaydayFreeOfTax,
	overridingLimitPence,
	paydayTaxPence,
	taxablePayPence,
	type YearIncome
} from './income-tax.ts';
import { employeeNationalInsurancePence } from './national-insurance.ts';
import { overtimePerPaydayPence } from './overtime.ts';
import { findPaydays } from './paydays.ts';
import {
	pensionContributionPence,
	reliefAtSourceSharesBp,
	taxReliefAddedPence
} from './pension.ts';
import { loanDeductionPence, studentLoanFigures } from './student-loans.ts';
import {
	checkTaxCodeForYear,
	isOnScottishBands,
	personalAllowanceAfterTaperPence,
	taxCodeFromAllowance,
	type TaxCode
} from './tax-code.ts';

/** Holds what a payroll year needs. The salary is yearly, never annual. */
export interface PayrollInput {
	/**
	 * Whole pence, 0 or more. The payroll refuses a year whose salary, overtime and bonus together
	 * pass `MAX_GROSS_PENCE`
	 */
	readonly yearlySalaryPence: number;
	readonly payFrequency: PayFrequency;
	readonly taxYear: TaxYear;
	/**
	 * Any payday of a weekly, two-weekly or four-weekly cycle, from any year, as YYYY-MM-DD
	 * with a four-digit year, on its regular date rather than a day it was moved to for a
	 * weekend or bank holiday. It decides whether the year has an extra payday. Left out when
	 * no payday is given, never an empty string. Monthly pay ignores it.
	 */
	readonly paydayDate?: string;
	/**
	 * A typed code, as `readTaxCode` reads it for the nation that `isScottish` gives, or a two
	 * jobs code for that nation; left out to build the code from the year's adjusted net income
	 */
	readonly taxCode?: TaxCode;
	/** The loans ticked; left out when no loan box is ticked, never passed empty */
	readonly studentLoans?: StudentLoans;
	readonly pension?: Pension;
	readonly bonus?: Bonus;
	readonly overtime?: Overtime;
	/**
	 * True for a pension paid through PAYE, entered beside a job: it is taxed on its own code as
	 * pay is, but takes no NI and no loan. False or left out for a job
	 */
	readonly isPensionIncome?: boolean;
	/**
	 * True for a Scottish taxpayer, whose built code starts with S and so uses the Scottish bands.
	 * The standard emergency code, typed, has no S, and its payslips use the rest-of-UK bands.
	 * False or left out for England, Wales and Northern Ireland
	 */
	readonly isScottish?: boolean;
}

/**
 * Holds the options entered beside the pay, before the pay is known: overtime is the choice its
 * fields give, on a salary or on pay by the hour.
 */
export interface PayOptions<T extends OvertimeChoice> extends Pick<
	PayrollInput,
	'payFrequency' | 'paydayDate' | 'taxCode' | 'studentLoans' | 'pension' | 'bonus'
> {
	readonly overtime?: T;
}

/** Holds one payslip's figures, or their sums for a year, in whole pence. */
export interface PayFigures {
	/** The salary's share, overtime and any bonus paid that payday, before any salary sacrifice */
	readonly grossPayPence: number;
	/**
	 * The salary sacrifice, the net pay contribution, or under relief at source the worker's
	 * payment, the gross less HMRC's part; 0 with no pension
	 */
	readonly pensionPence: number;
	/** Negative for a refund, which only a cumulative code can give */
	readonly incomeTaxPence: number;
	readonly nationalInsurancePence: number;
	/** One repayment for all the undergraduate plans ticked: whole pounds, in pence */
	readonly studentLoanPence: number;
	/** Whole pounds, in pence */
	readonly postgraduateLoanPence: number;
	/** Gross pay less the pension, income tax, National Insurance and both loans */
	readonly takeHomePence: number;
	/**
	 * On a suffix code the pay less one period's free pay, and 0 when free pay is larger; on a
	 * K code the pay plus one period's additional pay; on BR, a D code and NT the whole pay; and
	 * 0 on an extra payday that CWG2 2026 to 2027 paragraph 1.13.1 frees of tax. Nothing is
	 * taken for it: the tax itself is worked on pay to date, except where a payday is taxed
	 * alone. Under a salary sacrifice or net pay contribution it starts from pay after the
	 * contribution.
	 */
	readonly taxablePayPence: number;
	/** HMRC's part of a relief at source contribution, which is not taken from pay; 0 otherwise */
	readonly pensionTaxReliefPence: number;
}

export interface Payslip extends PayFigures {
	/** 1 to 12, 13, 26 or 52 in order, then one more on the extra payday */
	readonly paydayNumber: number;
	/**
	 * The payday's tax week, 1 to 52, or month, 1 to 12, whatever table a W1, M1 or X code
	 * works on; 53, 54 or 56 on the extra payday
	 */
	readonly taxPeriod: number;
	/** True when the overriding limit of half the payday's pay held tax back */
	readonly isTaxHeldBack: boolean;
}

/** Holds a tax year of payslips at one pay frequency. */
export interface PayrollYear {
	/**
	 * The code every payslip uses: the code passed in (typed, or built for two jobs), or one built
	 * once from the year's pay
	 */
	readonly taxCode: TaxCode;
	/** The ordinary payslips in order: 12, 13, 26 or 52 of them */
	readonly payslips: readonly Payslip[];
	/** The extra payday's payslip, week 53, 54 or 56, when the year has one */
	readonly extraPayslip?: Payslip & ExtraPayday;
	/** Each figure summed over every payslip, the extra one included */
	readonly year: PayFigures;
	/** The year's net income and adjusted net income, which the tax owed for the year uses */
	readonly income: YearIncome;
	/**
	 * Every payday's earnings for NI added up: gross pay less any salary sacrifice, and 0 for a
	 * pension
	 */
	readonly earningsForNationalInsurancePence: number;
	/** The year's gross relief at source contributions, HMRC's part included, and 0 otherwise */
	readonly reliefAtSourceContributionsPence: number;
}

interface PaydayPay {
	/** As `Payslip.paydayNumber` */
	readonly paydayNumber: number;
	/** As `Payslip.taxPeriod` */
	readonly taxPeriod: number;
	/** The salary's share, overtime, and the bonus on its payday */
	readonly grossPayPence: number;
	/** The gross contribution, HMRC's part included under relief at source; 0 with no pension */
	readonly grossContributionPence: number;
	/** HMRC's part under relief at source, and 0 otherwise */
	readonly pensionTaxReliefPence: number;
	/** Gross pay less a salary sacrifice, which NI and loans are worked on; 0 for a pension */
	readonly earningsForNationalInsurancePence: number;
	/** Gross pay less a salary sacrifice and a net pay contribution, which income tax is worked on */
	readonly payForTaxPence: number;
}

/** Holds a tax year's paydays and the pay on each, in order, with the extra payday last. */
interface PaidYear {
	readonly calendar: PayCalendar;
	readonly pays: readonly PaydayPay[];
}

/**
 * Runs a tax year of payslips at one pay frequency, as a payroll would, on the year's income tax
 * bands for the code, as `isOnScottishBands` tells them, and National Insurance category letter A.
 * Every payday pays the yearly salary ÷ 52, 26, 13 or 12 to the nearest penny and the same
 * overtime, the extra one included, and a bonus goes out with the payday chosen for it, as one
 * payment with that payday's salary. Each payday takes its own pension contribution on its own pay.
 * A salary sacrifice comes off before NI, loans and income tax; a net pay contribution before
 * income tax alone; and a relief at source payment after all three (CWG2 2026 to 2027 section 2.1;
 * Finance Act 2004, sections 192 and 193(2); HMRC's "Salary sacrifice for employers", "Overview").
 * A code passed in is used as it is; otherwise the code is built once, from the
 * year's adjusted net income with the extra payday, overtime and the bonus in it, and every
 * payday uses it (Income Tax Act 2007, sections 35 and 58). A cumulative code takes tax on pay to
 * date, in order, so a bonus enters pay to date on its payday, and a W1, M1 or X code takes each
 * payday alone (HMRC's Specification for PAYE Tax Table Routines v24.0, paragraphs 4.5.1 and 8.1).
 * No payday takes more tax than half its pay for income tax (paragraph 4.5.2); on a cumulative code
 * later paydays collect what that held back, as far as the limit lets them. The extra payday, week
 * 53, 54 or 56, takes no tax when CWG2 2026 to 2027 paragraph 1.13.1's test finds the year's free
 * pay covers the year's pay for income tax, and is otherwise taxed alone on the first payday's
 * table (paragraph 14.1). Every payday takes National Insurance and loans on its own earnings for
 * NI, with nothing carried from one to the next (CWG2 2026 to 2027 paragraph 3.1): one repayment
 * for the ticked undergraduate plan with the lowest threshold the year has, and one for the
 * postgraduate loan (the opening paragraphs and section 3 of HMRC's "Collection of student loans
 * from 6 April 2026"). Loans neither use nor change income tax. A pension paid through PAYE is
 * taxed on its code as pay is, but it is not earnings for NI (HMRC's National Insurance Manual,
 * NIM02717), so it takes no NI, and no loan, which is worked on the same earnings.
 * @returns Whole pence in every figure, and 0 in each for a salary of £0 with no overtime or
 *   bonus except a K code's taxable pay; or a message when the salary, the overtime of the
 *   ordinary paydays and the bonus together pass `MAX_GROSS_PENCE`, when the typed code is a D
 *   code the year's bands do not hold, when the pension is more than a payday's gross pay, or
 *   when it leaves a payslip below £0, since payroll cannot take more than the pay (Finance Act
 *   2004, section 193(4))
 */
export function runPayrollYear(input: PayrollInput): Result<PayrollYear> {
	const { payFrequency, taxYear, taxCode: typedTaxCode, studentLoans, pension } = input;
	const isScottish = input.isScottish === true;
	const paid = paydayPays(input);
	if (!paid.success) {
		return paid;
	}
	const { calendar, pays } = paid.data;
	const income = yearIncome(pays);
	let earningsForNationalInsurancePence = 0;
	let grossContributionsPence = 0;
	for (const pay of pays) {
		earningsForNationalInsurancePence += pay.earningsForNationalInsurancePence;
		grossContributionsPence += pay.grossContributionPence;
	}
	const taxCode =
		typedTaxCode ??
		taxCodeFromAllowance(
			personalAllowanceAfterTaperPence(income.adjustedNetIncomePence, taxYear),
			taxYear,
			isScottish
		);
	const bands = incomeTaxBands(taxYear, isOnScottishBands(taxCode));
	// A tax code holds no year, so its type cannot say that this year has its D code's rate
	const checkedTaxCode = checkTaxCodeForYear(taxCode, taxYear, isScottish);
	if (!checkedTaxCode.success) {
		return checkedTaxCode;
	}
	const { tableNumbers, extraPayday } = calendar;
	// Week 1, 2 or 4, or month 1: the table for one period's free pay and for a payday
	// taxed alone
	const [firstTableNumber] = tableNumbers;
	const firstTable = { taxCode, payFrequency, tableNumber: firstTableNumber };
	const studentLoan =
		studentLoans === undefined ? undefined : studentLoanFigures(studentLoans.plans, taxYear);
	const postgraduateLoan =
		studentLoans?.hasPostgraduateLoan === true ? taxYear.postgraduateLoan : undefined;
	// A loan is worked on the payday's earnings for NI (section 3 of HMRC's "Collection of
	// student loans from 6 April 2026")
	const loanPence = (pay: PaydayPay, loan?: StudentLoanFigures): number =>
		loan === undefined
			? 0
			: loanDeductionPence(pay.earningsForNationalInsurancePence, loan, payFrequency);
	// The overriding limit cuts the tax due to half the payday's pay for income tax, and never
	// cuts a refund
	function payslipWithTax(pay: PaydayPay, taxDuePence: number): Payslip {
		const incomeTaxPence = Math.min(taxDuePence, overridingLimitPence(pay.payForTaxPence));
		// Under relief at source the scheme claims HMRC's part, so the worker pays the rest
		const pensionPence = pay.grossContributionPence - pay.pensionTaxReliefPence;
		const nationalInsurancePence = employeeNationalInsurancePence(
			pay.earningsForNationalInsurancePence,
			payFrequency,
			taxYear
		);
		const studentLoanPence = loanPence(pay, studentLoan);
		const postgraduateLoanPence = loanPence(pay, postgraduateLoan);
		return {
			grossPayPence: pay.grossPayPence,
			pensionPence,
			incomeTaxPence,
			nationalInsurancePence,
			studentLoanPence,
			postgraduateLoanPence,
			takeHomePence:
				pay.grossPayPence -
				pensionPence -
				incomeTaxPence -
				nationalInsurancePence -
				studentLoanPence -
				postgraduateLoanPence,
			taxablePayPence: taxablePayPence({ ...firstTable, payForTaxPence: pay.payForTaxPence }),
			pensionTaxReliefPence: pay.pensionTaxReliefPence,
			paydayNumber: pay.paydayNumber,
			taxPeriod: pay.taxPeriod,
			isTaxHeldBack: incomeTaxPence < taxDuePence
		};
	}
	// A payday taxed alone passes its own pay as pay to date, on the first payday's table
	const taxAlonePence = (pay: PaydayPay): number =>
		paydayTaxPence({
			...firstTable,
			payToDatePence: pay.payForTaxPence,
			taxDeductedPence: 0,
			bands
		});

	const payslips: Payslip[] = [];
	let payToDatePence = 0;
	let taxDeductedPence = 0;
	for (const pay of pays.slice(0, tableNumbers.length)) {
		payToDatePence += pay.payForTaxPence;
		const taxDuePence = taxCode.isCumulative
			? paydayTaxPence({
					taxCode,
					payFrequency,
					tableNumber: pay.taxPeriod,
					payToDatePence,
					taxDeductedPence,
					bands
				})
			: taxAlonePence(pay);
		const payslip = payslipWithTax(pay, taxDuePence);
		// Only what was taken counts as deducted, so later paydays collect tax held back
		taxDeductedPence += payslip.incomeTaxPence;
		payslips.push(payslip);
	}
	let extraPayslip: (Payslip & ExtraPayday) | undefined;
	if (extraPayday !== undefined) {
		// The extra payday's pay comes last
		const extraPay = pays[tableNumbers.length];
		extraPayslip = {
			// With no tax taken, the taxable pay line shows £0.00 so that the two agree
			...(isExtraPaydayFreeOfTax(payToDatePence + extraPay.payForTaxPence, taxCode)
				? { ...payslipWithTax(extraPay, 0), taxablePayPence: 0 }
				: payslipWithTax(extraPay, taxAlonePence(extraPay))),
			...extraPayday
		};
	}
	const everyPayslip = extraPayslip === undefined ? payslips : [...payslips, extraPayslip];
	// Income tax takes at most half of pay for income tax, and NI and both loans together
	// under a quarter of earnings for NI, so only a pension can take a payslip below £0
	if (everyPayslip.some(({ takeHomePence }) => takeHomePence < 0)) {
		return { success: false, error: PENSION_OVER_TAKE_HOME_MESSAGE };
	}
	return {
		success: true,
		data: {
			taxCode,
			payslips,
			extraPayslip,
			year: sumPayFigures(everyPayslip),
			income,
			earningsForNationalInsurancePence,
			reliefAtSourceContributionsPence:
				pension?.relief === 'relief-at-source' ? grossContributionsPence : 0
		}
	};
}

/**
 * Works out a tax year's net income and adjusted net income from the same paydays and pay that
 * `runPayrollYear` starts from, with no tax run, so that they are known before a code is built
 * (Income Tax Act 2007, sections 23 and 58).
 * @returns Whole pence in each figure; or the message `runPayrollYear` gives when the salary,
 *   overtime and bonus pass `MAX_GROSS_PENCE`, or when the pension is more than a payday's
 *   gross pay
 */
export function incomeForYear(input: PayrollInput): Result<YearIncome> {
	const paid = paydayPays(input);
	if (!paid.success) {
		return paid;
	}
	return { success: true, data: yearIncome(paid.data.pays) };
}

/** Adds up each figure over the payslips or years given, with no rounding. */
export function sumPayFigures(figures: readonly PayFigures[]): PayFigures {
	const year = {
		grossPayPence: 0,
		pensionPence: 0,
		incomeTaxPence: 0,
		nationalInsurancePence: 0,
		studentLoanPence: 0,
		postgraduateLoanPence: 0,
		takeHomePence: 0,
		taxablePayPence: 0,
		pensionTaxReliefPence: 0
	};
	for (const each of figures) {
		year.grossPayPence += each.grossPayPence;
		year.pensionPence += each.pensionPence;
		year.incomeTaxPence += each.incomeTaxPence;
		year.nationalInsurancePence += each.nationalInsurancePence;
		year.studentLoanPence += each.studentLoanPence;
		year.postgraduateLoanPence += each.postgraduateLoanPence;
		year.takeHomePence += each.takeHomePence;
		year.taxablePayPence += each.taxablePayPence;
		year.pensionTaxReliefPence += each.pensionTaxReliefPence;
	}
	return year;
}

/**
 * Works out each payday's pay, in order, with the extra payday last when the year has one:
 * the salary's share, the overtime, the bonus on its payday, the pension contribution on that
 * payday's pay, and the pay that NI, loans and income tax each start from. Overtime and a
 * bonus are earnings for income tax and for NI (Income Tax (Earnings and Pensions) Act 2003,
 * section 62(2); Social Security Contributions and Benefits Act 1992, section 3(1)). Each
 * counts in qualifying earnings always (Pensions Act 2008, section 13(3)), and in pensionable
 * pay only when the scheme says so (the Pensions Regulator's detailed guidance no. 4,
 * paragraphs 54 and 58). Earnings for NI are cash pay after any sacrifice (SI 2001/1004,
 * Schedule 3, Part VI, paragraph 2(a)), and loans use the same pay (HMRC's "Student loan and
 * postgraduate loan repayment guidance for employers"). Under relief at source HMRC's part is
 * tax at the basic rate, read from the first band outside Scotland for every taxpayer, as
 * `reliefAtSourceSharesBp` explains (Finance Act 2004, section 192(2)).
 * @returns Whole pence in every figure; or a message when the salary, the overtime of the
 *   ordinary paydays and the bonus together pass `MAX_GROSS_PENCE`, or when a contribution is
 *   more than its payday's gross pay
 */
function paydayPays({
	yearlySalaryPence,
	payFrequency,
	taxYear,
	paydayDate,
	pension,
	bonus,
	overtime,
	isPensionIncome
}: PayrollInput): Result<PaidYear> {
	const overtimePence = overtime === undefined ? 0 : overtimePerPaydayPence(overtime, payFrequency);
	// The app's own cap, which keeps every product exact. It leaves out the extra payday and
	// the rounding of the salary's share, so with no overtime or bonus it refuses nothing the
	// salary field accepts
	if (
		yearlySalaryPence + overtimePence * PAYDAYS_PER_YEAR[payFrequency] + (bonus?.amountPence ?? 0) >
		MAX_GROSS_PENCE
	) {
		return { success: false, error: payCapMessage(formatPence(MAX_GROSS_PENCE)) };
	}
	const calendar = findPaydays(payFrequency, taxYear.startYear, paydayDate);
	const { tableNumbers, extraPayday } = calendar;
	// In a year with an extra payday the salary still splits into 52, 26 or 13 shares, so that
	// year pays one more share than a year without one: the app's own choice
	const salarySharePence = splitYearlyPayPence(yearlySalaryPence, PAYDAYS_PER_YEAR[payFrequency]);
	const pensionableOvertimePence = overtime?.isPensionable === true ? overtimePence : 0;
	const relief = pension?.relief;
	const taxPeriods =
		extraPayday === undefined ? tableNumbers : [...tableNumbers, extraPayday.weekNumber];
	const pays = taxPeriods.map((taxPeriod, index): PaydayPay => {
		const paydayNumber = index + 1;
		const bonusPence = bonus?.paydayNumber === paydayNumber ? bonus.amountPence : 0;
		const pensionableBonusPence = bonus?.isPensionable === true ? bonusPence : 0;
		const grossPayPence = salarySharePence + overtimePence + bonusPence;
		const grossContributionPence =
			pension === undefined
				? 0
				: pensionContributionPence(
						pension,
						{
							grossPayPence,
							pensionablePayPence:
								salarySharePence + pensionableOvertimePence + pensionableBonusPence
						},
						payFrequency,
						taxYear.pensionThresholds[payFrequency]
					);
		const payAfterSacrificePence =
			relief === 'salary-sacrifice' ? grossPayPence - grossContributionPence : grossPayPence;
		return {
			paydayNumber,
			taxPeriod,
			grossPayPence,
			grossContributionPence,
			pensionTaxReliefPence:
				relief === 'relief-at-source'
					? taxReliefAddedPence(grossContributionPence, reliefAtSourceSharesBp(taxYear).hmrcBp)
					: 0,
			// A pension paid through PAYE is not earnings for NI (NIM02717)
			earningsForNationalInsurancePence: isPensionIncome === true ? 0 : payAfterSacrificePence,
			payForTaxPence:
				relief === 'net-pay'
					? payAfterSacrificePence - grossContributionPence
					: payAfterSacrificePence
		};
	});
	if (pays.some((pay) => pay.grossContributionPence > pay.grossPayPence)) {
		return { success: false, error: PENSION_OVER_PAY_MESSAGE };
	}
	return { success: true, data: { calendar, pays } };
}

/**
 * Adds up a year's net income, the pay for income tax, and its adjusted net income, which
 * leaves out every contribution, relief at source gross included (Income Tax Act 2007,
 * sections 23 and 58).
 */
function yearIncome(pays: readonly PaydayPay[]): YearIncome {
	let netIncomePence = 0;
	let adjustedNetIncomePence = 0;
	for (const pay of pays) {
		netIncomePence += pay.payForTaxPence;
		adjustedNetIncomePence += pay.grossPayPence - pay.grossContributionPence;
	}
	return { netIncomePence, adjustedNetIncomePence };
}
