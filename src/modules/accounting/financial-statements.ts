import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel, type IAccount } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import {
  AccountType,
  CashFlowCategory,
  JournalEntryStatus,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
} from "@/lib/db/types";
import { AppError } from "@/lib/security/errors";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import { getFiscalYearWindowForDate } from "./fiscal-periods";

const POSTED_STATUSES = [JournalEntryStatus.POSTED, JournalEntryStatus.REVERSED];

export interface ReportAccountLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  category: string;
  subcategory: string | null;
  amount: string;
}

export interface ComparisonMetric {
  current: string;
  previous: string;
  absoluteDifference: string;
  percentageChange: string | null;
}

/**
 * Computes raw (debit - credit) minor units per accountId for posted entries in a date window.
 * Never uses JavaScript floating-point arithmetic.
 */
export async function getPostedNetUnitsByAccount(
  organizationId: string,
  range?: { startDate?: Date; endDate?: Date }
): Promise<Map<string, bigint>> {
  const entryQuery: Record<string, unknown> = {
    organizationId,
    status: { $in: POSTED_STATUSES },
  };

  if (range?.startDate || range?.endDate) {
    const dateFilter: Record<string, Date> = {};
    if (range.startDate) dateFilter.$gte = range.startDate;
    if (range.endDate) dateFilter.$lte = range.endDate;
    entryQuery.entryDate = dateFilter;
  }

  const entries = await JournalEntryModel.find(entryQuery)
    .select("_id")
    .lean();

  const result = new Map<string, bigint>();
  if (entries.length === 0) {
    return result;
  }

  const lines = await JournalLineModel.find({
    organizationId,
    journalEntryId: { $in: entries.map((e) => e._id) },
  }).lean();

  for (const line of lines) {
    const debitUnits = parseDecimalToMinorUnits(line.debit);
    const creditUnits = parseDecimalToMinorUnits(line.credit);
    const prev = result.get(line.accountId) ?? BigInt(0);
    result.set(line.accountId, prev + (debitUnits - creditUnits));
  }

  return result;
}

/**
 * Computes a safe comparison metric between two BigInt minor-unit values.
 * Handles division by zero by returning `percentageChange: null`.
 */
export function buildComparisonMetric(
  currentUnits: bigint,
  previousUnits: bigint
): ComparisonMetric {
  const diffUnits = currentUnits - previousUnits;
  let percentageChange: string | null = null;

  if (previousUnits !== BigInt(0)) {
    const absPrev = previousUnits < BigInt(0) ? -previousUnits : previousUnits;
    // Scale by 10000 for 2-decimal percentage in BigInt: (diff * 100 * 100) / absPrev
    const scaledPct = (diffUnits * BigInt(10000)) / absPrev;
    const neg = scaledPct < BigInt(0);
    const absPct = neg ? -scaledPct : scaledPct;
    const whole = absPct / BigInt(100);
    const frac = (absPct % BigInt(100)).toString().padStart(2, "0");
    percentageChange = `${neg ? "-" : ""}${whole.toString()}.${frac}`;
  }

  return {
    current: minorUnitsToFixed(currentUnits),
    previous: minorUnitsToFixed(previousUnits),
    absoluteDifference: minorUnitsToFixed(diffUnits),
    percentageChange,
  };
}

export interface BalanceSheetReport {
  organizationId: string;
  currency: string;
  asOfDate: Date;
  assets: {
    currentAssets: ReportAccountLine[];
    nonCurrentAssets: ReportAccountLine[];
    totalCurrentAssets: string;
    totalNonCurrentAssets: string;
    totalAssets: string;
  };
  liabilities: {
    currentLiabilities: ReportAccountLine[];
    nonCurrentLiabilities: ReportAccountLine[];
    totalCurrentLiabilities: string;
    totalNonCurrentLiabilities: string;
    totalLiabilities: string;
  };
  equity: {
    ownersEquity: ReportAccountLine[];
    retainedEarnings: string;
    currentPeriodNetProfitLoss: string;
    totalEquity: string;
  };
  totalLiabilitiesAndEquity: string;
  difference: string;
  isBalanced: boolean;
}

export async function getBalanceSheet(
  userId: string,
  organizationId: string,
  asOfDate = new Date()
): Promise<BalanceSheetReport> {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:read",
    organizationId
  );
  await connectToDatabase();

  const fyWindow = getFiscalYearWindowForDate(
    asOfDate,
    context.organization.fiscalYearStartMonth
  );
  const beforeCurrentFy = new Date(fyWindow.startDate.getTime() - 1);

  const [accounts, cumulativeNetMap, priorPeriodNetMap, currentPeriodNetMap] =
    await Promise.all([
      AccountModel.find({ organizationId }).sort({ code: 1 }).lean(),
      getPostedNetUnitsByAccount(organizationId, { endDate: asOfDate }),
      getPostedNetUnitsByAccount(organizationId, { endDate: beforeCurrentFy }),
      getPostedNetUnitsByAccount(organizationId, {
        startDate: fyWindow.startDate,
        endDate: asOfDate,
      }),
    ]);

  const currentAssets: ReportAccountLine[] = [];
  const nonCurrentAssets: ReportAccountLine[] = [];
  const currentLiabilities: ReportAccountLine[] = [];
  const nonCurrentLiabilities: ReportAccountLine[] = [];
  const ownersEquity: ReportAccountLine[] = [];

  let totalCurrentAssets = BigInt(0);
  let totalNonCurrentAssets = BigInt(0);
  let totalCurrentLiabilities = BigInt(0);
  let totalNonCurrentLiabilities = BigInt(0);
  let totalOwnersEquity = BigInt(0);
  let explicitRetainedEarnings = BigInt(0);
  let priorPeriodNetProfitLoss = BigInt(0);
  let currentPeriodNetProfitLoss = BigInt(0);

  for (const acc of accounts) {
    const rawCum = cumulativeNetMap.get(acc._id) ?? BigInt(0);

    if (acc.type === AccountType.REVENUE || acc.type === AccountType.EXPENSE) {
      // Credit - Debit = Profit (+), Debit - Credit = Loss (-)
      const priorRaw = priorPeriodNetMap.get(acc._id) ?? BigInt(0);
      const currRaw = currentPeriodNetMap.get(acc._id) ?? BigInt(0);
      priorPeriodNetProfitLoss += -priorRaw;
      currentPeriodNetProfitLoss += -currRaw;
      continue;
    }

    // Inactive accounts excluded only if they have zero reportable balance
    if (!acc.isActive && rawCum === BigInt(0)) {
      continue;
    }

    if (acc.type === AccountType.ASSET) {
      const units = rawCum; // normal debit balance
      const line: ReportAccountLine = {
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        category: acc.category,
        subcategory: acc.subcategory,
        amount: minorUnitsToFixed(units),
      };
      if (
        acc.category === "FIXED_ASSET" ||
        acc.category === "NON_CURRENT_ASSET"
      ) {
        nonCurrentAssets.push(line);
        totalNonCurrentAssets += units;
      } else {
        currentAssets.push(line);
        totalCurrentAssets += units;
      }
    } else if (acc.type === AccountType.LIABILITY) {
      const units = -rawCum; // normal credit balance
      const line: ReportAccountLine = {
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        category: acc.category,
        subcategory: acc.subcategory,
        amount: minorUnitsToFixed(units),
      };
      if (
        acc.category === "NON_CURRENT_LIABILITY" ||
        acc.category === "LONG_TERM_LIABILITY"
      ) {
        nonCurrentLiabilities.push(line);
        totalNonCurrentLiabilities += units;
      } else {
        currentLiabilities.push(line);
        totalCurrentLiabilities += units;
      }
    } else if (acc.type === AccountType.EQUITY) {
      const units = -rawCum; // normal credit balance
      if (acc.subcategory === "RETAINED_EARNINGS") {
        explicitRetainedEarnings += units;
      } else {
        ownersEquity.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(units),
        });
        totalOwnersEquity += units;
      }
    }
  }

  const totalAssets = totalCurrentAssets + totalNonCurrentAssets;
  const totalLiabilities = totalCurrentLiabilities + totalNonCurrentLiabilities;
  const retainedEarnings = explicitRetainedEarnings + priorPeriodNetProfitLoss;
  const totalEquity =
    totalOwnersEquity + retainedEarnings + currentPeriodNetProfitLoss;
  const totalLiabilitiesAndEquity = totalLiabilities + totalEquity;
  const difference = totalAssets - totalLiabilitiesAndEquity;

  return {
    organizationId,
    currency: context.organization.currency,
    asOfDate,
    assets: {
      currentAssets,
      nonCurrentAssets,
      totalCurrentAssets: minorUnitsToFixed(totalCurrentAssets),
      totalNonCurrentAssets: minorUnitsToFixed(totalNonCurrentAssets),
      totalAssets: minorUnitsToFixed(totalAssets),
    },
    liabilities: {
      currentLiabilities,
      nonCurrentLiabilities,
      totalCurrentLiabilities: minorUnitsToFixed(totalCurrentLiabilities),
      totalNonCurrentLiabilities: minorUnitsToFixed(totalNonCurrentLiabilities),
      totalLiabilities: minorUnitsToFixed(totalLiabilities),
    },
    equity: {
      ownersEquity,
      retainedEarnings: minorUnitsToFixed(retainedEarnings),
      currentPeriodNetProfitLoss: minorUnitsToFixed(currentPeriodNetProfitLoss),
      totalEquity: minorUnitsToFixed(totalEquity),
    },
    totalLiabilitiesAndEquity: minorUnitsToFixed(totalLiabilitiesAndEquity),
    difference: minorUnitsToFixed(difference),
    isBalanced: difference === BigInt(0),
  };
}

export interface IncomeStatementPeriodSummary {
  startDate: Date;
  endDate: Date;
  revenueAccounts: ReportAccountLine[];
  salesReturnsAccounts: ReportAccountLine[];
  cogsAccounts: ReportAccountLine[];
  operatingExpenseAccounts: ReportAccountLine[];
  otherIncomeAndExpenseAccounts: ReportAccountLine[];
  grossRevenue: string;
  salesReturnsAndAllowances: string;
  netRevenue: string;
  costOfGoodsSold: string;
  grossProfit: string;
  operatingExpenses: string;
  operatingProfit: string;
  otherIncomeAndExpenses: string;
  netProfitLoss: string;
}

export interface IncomeStatementReport {
  organizationId: string;
  currency: string;
  current: IncomeStatementPeriodSummary;
  previous: IncomeStatementPeriodSummary | null;
  comparison: {
    netRevenue: ComparisonMetric;
    grossProfit: ComparisonMetric;
    operatingProfit: ComparisonMetric;
    netProfitLoss: ComparisonMetric;
  } | null;
}

interface IncomeUnitsBucket {
  grossRevenue: bigint;
  salesReturns: bigint;
  netRevenue: bigint;
  cogs: bigint;
  grossProfit: bigint;
  operatingExpenses: bigint;
  operatingProfit: bigint;
  otherIncomeAndExpenses: bigint;
  netProfitLoss: bigint;
}

function computeIncomeStatementForRange(
  accounts: IAccount[],
  rawNetMap: Map<string, bigint>,
  startDate: Date,
  endDate: Date
): { summary: IncomeStatementPeriodSummary; units: IncomeUnitsBucket } {
  const revenueAccounts: ReportAccountLine[] = [];
  const salesReturnsAccounts: ReportAccountLine[] = [];
  const cogsAccounts: ReportAccountLine[] = [];
  const operatingExpenseAccounts: ReportAccountLine[] = [];
  const otherIncomeAndExpenseAccounts: ReportAccountLine[] = [];

  let grossRevenue = BigInt(0);
  let salesReturns = BigInt(0);
  let cogs = BigInt(0);
  let operatingExpenses = BigInt(0);
  let otherIncomeAndExpenses = BigInt(0);

  for (const acc of accounts) {
    if (acc.type !== AccountType.REVENUE && acc.type !== AccountType.EXPENSE) {
      continue;
    }

    const raw = rawNetMap.get(acc._id) ?? BigInt(0);
    if (!acc.isActive && raw === BigInt(0)) {
      continue;
    }

    if (acc.type === AccountType.REVENUE) {
      if (
        acc.category === "CONTRA_REVENUE" ||
        acc.subcategory === "SALES_RETURNS"
      ) {
        const deduction = raw; // debit - credit
        salesReturnsAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(deduction),
        });
        salesReturns += deduction;
      } else if (acc.category === "OTHER_INCOME") {
        const income = -raw; // credit - debit
        otherIncomeAndExpenseAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(income),
        });
        otherIncomeAndExpenses += income;
      } else {
        const rev = -raw; // credit - debit
        revenueAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(rev),
        });
        grossRevenue += rev;
      }
    } else if (acc.type === AccountType.EXPENSE) {
      const exp = raw; // debit - credit
      if (acc.category === "COST_OF_SALES" || acc.subcategory === "COGS") {
        cogsAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(exp),
        });
        cogs += exp;
      } else if (acc.category === "OTHER_EXPENSE") {
        otherIncomeAndExpenseAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(-exp),
        });
        otherIncomeAndExpenses -= exp;
      } else {
        operatingExpenseAccounts.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          category: acc.category,
          subcategory: acc.subcategory,
          amount: minorUnitsToFixed(exp),
        });
        operatingExpenses += exp;
      }
    }
  }

  const netRevenue = grossRevenue - salesReturns;
  const grossProfit = netRevenue - cogs;
  const operatingProfit = grossProfit - operatingExpenses;
  const netProfitLoss = operatingProfit + otherIncomeAndExpenses;

  return {
    summary: {
      startDate,
      endDate,
      revenueAccounts,
      salesReturnsAccounts,
      cogsAccounts,
      operatingExpenseAccounts,
      otherIncomeAndExpenseAccounts,
      grossRevenue: minorUnitsToFixed(grossRevenue),
      salesReturnsAndAllowances: minorUnitsToFixed(salesReturns),
      netRevenue: minorUnitsToFixed(netRevenue),
      costOfGoodsSold: minorUnitsToFixed(cogs),
      grossProfit: minorUnitsToFixed(grossProfit),
      operatingExpenses: minorUnitsToFixed(operatingExpenses),
      operatingProfit: minorUnitsToFixed(operatingProfit),
      otherIncomeAndExpenses: minorUnitsToFixed(otherIncomeAndExpenses),
      netProfitLoss: minorUnitsToFixed(netProfitLoss),
    },
    units: {
      grossRevenue,
      salesReturns,
      netRevenue,
      cogs,
      grossProfit,
      operatingExpenses,
      operatingProfit,
      otherIncomeAndExpenses,
      netProfitLoss,
    },
  };
}

export async function getIncomeStatement(
  userId: string,
  organizationId: string,
  options: {
    startDate: Date;
    endDate: Date;
    comparePrevious?: boolean;
  }
): Promise<IncomeStatementReport> {
  if (options.startDate > options.endDate) {
    throw new AppError("startDate must be before or equal to endDate.", 400, "INVALID_DATE_RANGE");
  }

  const context = await requireOrganizationPermission(
    userId,
    "accounting:read",
    organizationId
  );
  await connectToDatabase();

  const accounts = await AccountModel.find({ organizationId })
    .sort({ code: 1 })
    .lean();

  const currentMap = await getPostedNetUnitsByAccount(organizationId, {
    startDate: options.startDate,
    endDate: options.endDate,
  });

  const currentResult = computeIncomeStatementForRange(
    accounts,
    currentMap,
    options.startDate,
    options.endDate
  );

  let previousSummary: IncomeStatementPeriodSummary | null = null;
  let comparison: IncomeStatementReport["comparison"] = null;

  if (options.comparePrevious) {
    const durationMs =
      options.endDate.getTime() - options.startDate.getTime();
    const prevEnd = new Date(options.startDate.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - durationMs);

    const prevMap = await getPostedNetUnitsByAccount(organizationId, {
      startDate: prevStart,
      endDate: prevEnd,
    });

    const prevResult = computeIncomeStatementForRange(
      accounts,
      prevMap,
      prevStart,
      prevEnd
    );

    previousSummary = prevResult.summary;
    comparison = {
      netRevenue: buildComparisonMetric(
        currentResult.units.netRevenue,
        prevResult.units.netRevenue
      ),
      grossProfit: buildComparisonMetric(
        currentResult.units.grossProfit,
        prevResult.units.grossProfit
      ),
      operatingProfit: buildComparisonMetric(
        currentResult.units.operatingProfit,
        prevResult.units.operatingProfit
      ),
      netProfitLoss: buildComparisonMetric(
        currentResult.units.netProfitLoss,
        prevResult.units.netProfitLoss
      ),
    };
  }

  return {
    organizationId,
    currency: context.organization.currency,
    current: currentResult.summary,
    previous: previousSummary,
    comparison,
  };
}

/**
 * Classifies an account for Indirect Cash Flow Statement using explicit `cashFlowCategory`
 * when set, or deterministic backward-compatible `type`/`category`/`subcategory` rules.
 */
export function resolveCashFlowCategory(acc: {
  type: AccountType;
  category: string;
  subcategory: string | null;
  cashFlowCategory?: CashFlowCategory | null;
}): CashFlowCategory {
  if (acc.cashFlowCategory) {
    return acc.cashFlowCategory;
  }

  if (acc.type === AccountType.ASSET) {
    if (acc.subcategory === "CASH" || acc.subcategory === "BANK") {
      return CashFlowCategory.CASH_EQUIVALENT;
    }
    if (
      acc.category === "FIXED_ASSET" ||
      acc.category === "NON_CURRENT_ASSET"
    ) {
      return CashFlowCategory.INVESTING;
    }
    return CashFlowCategory.OPERATING;
  }

  if (acc.type === AccountType.LIABILITY) {
    if (
      acc.category === "NON_CURRENT_LIABILITY" ||
      acc.category === "LONG_TERM_LIABILITY"
    ) {
      return CashFlowCategory.FINANCING;
    }
    return CashFlowCategory.OPERATING;
  }

  if (acc.type === AccountType.EQUITY) {
    return CashFlowCategory.FINANCING;
  }

  return CashFlowCategory.OPERATING;
}
