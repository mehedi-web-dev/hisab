import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import {
  AccountType,
  CashFlowCategory,
  minorUnitsToFixed,
} from "@/lib/db/types";
import { AppError } from "@/lib/security/errors";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import {
  getPostedNetUnitsByAccount,
  resolveCashFlowCategory,
} from "./financial-statements";

export interface CashFlowLineItem {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: string;
}

export interface CashFlowStatementReport {
  organizationId: string;
  currency: string;
  startDate: Date;
  endDate: Date;
  operatingActivities: {
    netProfitLoss: string;
    nonCashAdjustments: CashFlowLineItem[];
    totalNonCashAdjustments: string;
    workingCapitalChanges: CashFlowLineItem[];
    totalWorkingCapitalChanges: string;
    netCashFromOperating: string;
  };
  investingActivities: {
    items: CashFlowLineItem[];
    netCashFromInvesting: string;
  };
  financingActivities: {
    items: CashFlowLineItem[];
    netCashFromFinancing: string;
  };
  netChangeInCash: string;
  openingCashBalance: string;
  closingCashBalance: string;
  actualClosingCashBalance: string;
  reconciliationDifference: string;
  isReconciled: boolean;
}

export async function getCashFlowStatement(
  userId: string,
  organizationId: string,
  options: {
    startDate: Date;
    endDate: Date;
  }
): Promise<CashFlowStatementReport> {
  if (options.startDate > options.endDate) {
    throw new AppError(
      "startDate must be before or equal to endDate.",
      400,
      "INVALID_DATE_RANGE"
    );
  }

  const context = await requireOrganizationPermission(
    userId,
    "accounting:read",
    organizationId
  );
  await connectToDatabase();

  const beforeStart = new Date(options.startDate.getTime() - 1);

  const [accounts, openingMap, periodMap] = await Promise.all([
    AccountModel.find({ organizationId }).sort({ code: 1 }).lean(),
    getPostedNetUnitsByAccount(organizationId, { endDate: beforeStart }),
    getPostedNetUnitsByAccount(organizationId, {
      startDate: options.startDate,
      endDate: options.endDate,
    }),
  ]);

  let netProfitLossUnits = BigInt(0);
  let totalNonCashUnits = BigInt(0);
  let totalWorkingCapitalUnits = BigInt(0);
  let totalInvestingUnits = BigInt(0);
  let totalFinancingUnits = BigInt(0);
  let openingCashUnits = BigInt(0);
  let periodCashDeltaUnits = BigInt(0);

  const nonCashAdjustments: CashFlowLineItem[] = [];
  const workingCapitalChanges: CashFlowLineItem[] = [];
  const investingItems: CashFlowLineItem[] = [];
  const financingItems: CashFlowLineItem[] = [];

  for (const acc of accounts) {
    const periodRaw = periodMap.get(acc._id) ?? BigInt(0); // debit - credit
    const openingRaw = openingMap.get(acc._id) ?? BigInt(0);
    const cfCategory = resolveCashFlowCategory(acc);

    if (cfCategory === CashFlowCategory.CASH_EQUIVALENT) {
      openingCashUnits += openingRaw;
      periodCashDeltaUnits += periodRaw;
      continue;
    }

    if (acc.type === AccountType.REVENUE || acc.type === AccountType.EXPENSE) {
      const profitImpact = -periodRaw; // credit - debit
      netProfitLossUnits += profitImpact;

      if (cfCategory === CashFlowCategory.NON_CASH && periodRaw !== BigInt(0)) {
        // Reverse non-cash P&L item back out of Net Profit/Loss
        const adjustment = periodRaw;
        nonCashAdjustments.push({
          accountId: acc._id,
          accountCode: acc.code,
          accountName: acc.name,
          amount: minorUnitsToFixed(adjustment),
        });
        totalNonCashUnits += adjustment;
      }
      continue;
    }

    if (periodRaw === BigInt(0)) {
      continue;
    }

    // Balance sheet non-cash accounts: cash impact = -(debit - credit) = credit - debit
    const cashImpact = -periodRaw;

    if (cfCategory === CashFlowCategory.NON_CASH) {
      nonCashAdjustments.push({
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        amount: minorUnitsToFixed(cashImpact),
      });
      totalNonCashUnits += cashImpact;
    } else if (cfCategory === CashFlowCategory.OPERATING) {
      workingCapitalChanges.push({
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        amount: minorUnitsToFixed(cashImpact),
      });
      totalWorkingCapitalUnits += cashImpact;
    } else if (cfCategory === CashFlowCategory.INVESTING) {
      investingItems.push({
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        amount: minorUnitsToFixed(cashImpact),
      });
      totalInvestingUnits += cashImpact;
    } else if (cfCategory === CashFlowCategory.FINANCING) {
      financingItems.push({
        accountId: acc._id,
        accountCode: acc.code,
        accountName: acc.name,
        amount: minorUnitsToFixed(cashImpact),
      });
      totalFinancingUnits += cashImpact;
    }
  }

  const netCashFromOperating =
    netProfitLossUnits + totalNonCashUnits + totalWorkingCapitalUnits;
  const netChangeInCash =
    netCashFromOperating + totalInvestingUnits + totalFinancingUnits;
  const closingCashBalance = openingCashUnits + netChangeInCash;
  const actualClosingCashBalance = openingCashUnits + periodCashDeltaUnits;
  const reconciliationDiff = actualClosingCashBalance - closingCashBalance;

  return {
    organizationId,
    currency: context.organization.currency,
    startDate: options.startDate,
    endDate: options.endDate,
    operatingActivities: {
      netProfitLoss: minorUnitsToFixed(netProfitLossUnits),
      nonCashAdjustments,
      totalNonCashAdjustments: minorUnitsToFixed(totalNonCashUnits),
      workingCapitalChanges,
      totalWorkingCapitalChanges: minorUnitsToFixed(totalWorkingCapitalUnits),
      netCashFromOperating: minorUnitsToFixed(netCashFromOperating),
    },
    investingActivities: {
      items: investingItems,
      netCashFromInvesting: minorUnitsToFixed(totalInvestingUnits),
    },
    financingActivities: {
      items: financingItems,
      netCashFromFinancing: minorUnitsToFixed(totalFinancingUnits),
    },
    netChangeInCash: minorUnitsToFixed(netChangeInCash),
    openingCashBalance: minorUnitsToFixed(openingCashUnits),
    closingCashBalance: minorUnitsToFixed(closingCashBalance),
    actualClosingCashBalance: minorUnitsToFixed(actualClosingCashBalance),
    reconciliationDifference: minorUnitsToFixed(reconciliationDiff),
    isReconciled: reconciliationDiff === BigInt(0),
  };
}
