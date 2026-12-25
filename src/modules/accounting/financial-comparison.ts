import { parseDecimalToMinorUnits } from "@/lib/db/types";
import { AppError } from "@/lib/security/errors";
import {
  type ComparisonMetric,
  buildComparisonMetric,
  getBalanceSheet,
  getIncomeStatement,
} from "./financial-statements";

export interface FinancialComparisonReport {
  organizationId: string;
  currency: string;
  currentPeriod: { startDate: Date; endDate: Date };
  previousPeriod: { startDate: Date; endDate: Date };
  incomeStatementComparison: {
    netRevenue: ComparisonMetric;
    costOfGoodsSold: ComparisonMetric;
    grossProfit: ComparisonMetric;
    operatingExpenses: ComparisonMetric;
    operatingProfit: ComparisonMetric;
    netProfitLoss: ComparisonMetric;
  };
  balanceSheetComparison: {
    currentAsOfDate: Date;
    previousAsOfDate: Date;
    totalAssets: ComparisonMetric;
    totalLiabilities: ComparisonMetric;
    totalEquity: ComparisonMetric;
  };
}

export async function getFinancialComparison(
  userId: string,
  organizationId: string,
  options: {
    startDate: Date;
    endDate: Date;
    compareStartDate?: Date;
    compareEndDate?: Date;
  }
): Promise<FinancialComparisonReport> {
  if (options.startDate > options.endDate) {
    throw new AppError(
      "startDate must be before or equal to endDate.",
      400,
      "INVALID_DATE_RANGE"
    );
  }

  const durationMs = options.endDate.getTime() - options.startDate.getTime();
  const prevEnd =
    options.compareEndDate ?? new Date(options.startDate.getTime() - 1);
  const prevStart =
    options.compareStartDate ?? new Date(prevEnd.getTime() - durationMs);

  const [currentIs, previousIs, currentBs, previousBs] = await Promise.all([
    getIncomeStatement(userId, organizationId, {
      startDate: options.startDate,
      endDate: options.endDate,
      comparePrevious: false,
    }),
    getIncomeStatement(userId, organizationId, {
      startDate: prevStart,
      endDate: prevEnd,
      comparePrevious: false,
    }),
    getBalanceSheet(userId, organizationId, options.endDate),
    getBalanceSheet(userId, organizationId, prevEnd),
  ]);

  return {
    organizationId,
    currency: currentIs.currency,
    currentPeriod: { startDate: options.startDate, endDate: options.endDate },
    previousPeriod: { startDate: prevStart, endDate: prevEnd },
    incomeStatementComparison: {
      netRevenue: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.netRevenue),
        parseDecimalToMinorUnits(previousIs.current.netRevenue)
      ),
      costOfGoodsSold: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.costOfGoodsSold),
        parseDecimalToMinorUnits(previousIs.current.costOfGoodsSold)
      ),
      grossProfit: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.grossProfit),
        parseDecimalToMinorUnits(previousIs.current.grossProfit)
      ),
      operatingExpenses: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.operatingExpenses),
        parseDecimalToMinorUnits(previousIs.current.operatingExpenses)
      ),
      operatingProfit: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.operatingProfit),
        parseDecimalToMinorUnits(previousIs.current.operatingProfit)
      ),
      netProfitLoss: buildComparisonMetric(
        parseDecimalToMinorUnits(currentIs.current.netProfitLoss),
        parseDecimalToMinorUnits(previousIs.current.netProfitLoss)
      ),
    },
    balanceSheetComparison: {
      currentAsOfDate: options.endDate,
      previousAsOfDate: prevEnd,
      totalAssets: buildComparisonMetric(
        parseDecimalToMinorUnits(currentBs.assets.totalAssets),
        parseDecimalToMinorUnits(previousBs.assets.totalAssets)
      ),
      totalLiabilities: buildComparisonMetric(
        parseDecimalToMinorUnits(currentBs.liabilities.totalLiabilities),
        parseDecimalToMinorUnits(previousBs.liabilities.totalLiabilities)
      ),
      totalEquity: buildComparisonMetric(
        parseDecimalToMinorUnits(currentBs.equity.totalEquity),
        parseDecimalToMinorUnits(previousBs.equity.totalEquity)
      ),
    },
  };
}
