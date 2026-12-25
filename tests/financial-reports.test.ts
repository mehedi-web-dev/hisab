import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  AccountType,
  CashFlowCategory,
  OrganizationRole,
  toDecimal128,
} from "@/lib/db/types";
import { ForbiddenError } from "@/lib/security/errors";
import { buildComparisonMetric } from "@/modules/accounting/financial-statements";

const {
  mockRequireOrgPermission,
  mockAccountModel,
  mockJournalEntryModel,
  mockJournalLineModel,
} = vi.hoisted(() => ({
  mockRequireOrgPermission: vi.fn(),
  mockAccountModel: { find: vi.fn() },
  mockJournalEntryModel: { find: vi.fn() },
  mockJournalLineModel: { find: vi.fn() },
}));

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));
vi.mock("@/modules/organizations/tenant", () => ({
  requireOrganizationPermission: mockRequireOrgPermission,
}));
vi.mock("@/lib/db/models/accounting/account.model", () => ({
  AccountModel: mockAccountModel,
}));
vi.mock("@/lib/db/models/accounting/journal-entry.model", () => ({
  JournalEntryModel: mockJournalEntryModel,
}));
vi.mock("@/lib/db/models/accounting/journal-line.model", () => ({
  JournalLineModel: mockJournalLineModel,
}));

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "33333333-3333-4333-8333-333333333333";

const CASH_ID = "acc-cash";
const AR_ID = "acc-ar";
const EQUIP_ID = "acc-equip";
const AP_ID = "acc-ap";
const LOAN_ID = "acc-loan";
const EQ_ID = "acc-eq";
const RE_ID = "acc-re";
const SALES_ID = "acc-sales";
const RETURNS_ID = "acc-returns";
const COGS_ID = "acc-cogs";
const OPEX_ID = "acc-opex";
const DEPR_EXP_ID = "acc-depr-exp";
const INACTIVE_HIST_ID = "acc-inactive-hist";
const INACTIVE_ZERO_ID = "acc-inactive-zero";

const SAMPLE_ACCOUNTS = [
  { _id: CASH_ID, code: "1010", name: "Cash", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "CASH", cashFlowCategory: null, isActive: true },
  { _id: AR_ID, code: "1100", name: "Accounts Receivable", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "RECEIVABLES", cashFlowCategory: null, isActive: true },
  { _id: EQUIP_ID, code: "1500", name: "Equipment", type: AccountType.ASSET, category: "FIXED_ASSET", subcategory: "EQUIPMENT", cashFlowCategory: null, isActive: true },
  { _id: AP_ID, code: "2010", name: "Accounts Payable", type: AccountType.LIABILITY, category: "CURRENT_LIABILITY", subcategory: "PAYABLES", cashFlowCategory: null, isActive: true },
  { _id: LOAN_ID, code: "2500", name: "Bank Loan", type: AccountType.LIABILITY, category: "NON_CURRENT_LIABILITY", subcategory: "LOAN", cashFlowCategory: null, isActive: true },
  { _id: EQ_ID, code: "3010", name: "Owner's Equity", type: AccountType.EQUITY, category: "EQUITY", subcategory: "CAPITAL", cashFlowCategory: null, isActive: true },
  { _id: RE_ID, code: "3020", name: "Retained Earnings", type: AccountType.EQUITY, category: "EQUITY", subcategory: "RETAINED_EARNINGS", cashFlowCategory: null, isActive: true },
  { _id: SALES_ID, code: "4010", name: "Sales Revenue", type: AccountType.REVENUE, category: "OPERATING_REVENUE", subcategory: "SALES", cashFlowCategory: null, isActive: true },
  { _id: RETURNS_ID, code: "4050", name: "Sales Returns", type: AccountType.REVENUE, category: "CONTRA_REVENUE", subcategory: "SALES_RETURNS", cashFlowCategory: null, isActive: true },
  { _id: COGS_ID, code: "5010", name: "COGS", type: AccountType.EXPENSE, category: "COST_OF_SALES", subcategory: "COGS", cashFlowCategory: null, isActive: true },
  { _id: OPEX_ID, code: "5100", name: "Operating Expenses", type: AccountType.EXPENSE, category: "OPERATING_EXPENSE", subcategory: "GENERAL", cashFlowCategory: null, isActive: true },
  { _id: DEPR_EXP_ID, code: "5400", name: "Depreciation", type: AccountType.EXPENSE, category: "OPERATING_EXPENSE", subcategory: "DEPRECIATION", cashFlowCategory: CashFlowCategory.NON_CASH, isActive: true },
  { _id: INACTIVE_HIST_ID, code: "1090", name: "Old Bank", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "BANK", cashFlowCategory: null, isActive: false },
  { _id: INACTIVE_ZERO_ID, code: "1095", name: "Unused Bank", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "BANK", cashFlowCategory: null, isActive: false },
];

function makeTenantContext() {
  return {
    userId: USER_ID,
    role: OrganizationRole.OWNER,
    organization: {
      id: ORG_ID,
      name: "Test Org",
      slug: "test-org",
      currency: "BDT",
      fiscalYearStartMonth: 7,
      timezone: "Asia/Dhaka",
      locale: "en",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };
}

describe("Phase 2.3 Financial Reporting Engine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireOrgPermission.mockResolvedValue(makeTenantContext());
    mockAccountModel.find.mockReturnValue({
      sort: () => ({ lean: async () => SAMPLE_ACCOUNTS }),
    });
  });

  it("handles safe comparison metrics including division by zero", () => {
    const zeroPrev = buildComparisonMetric(BigInt(5000000), BigInt(0));
    expect(zeroPrev.current).toBe("500.00");
    expect(zeroPrev.previous).toBe("0.00");
    expect(zeroPrev.absoluteDifference).toBe("500.00");
    expect(zeroPrev.percentageChange).toBeNull();

    const growth = buildComparisonMetric(BigInt(1500000), BigInt(1000000));
    expect(growth.percentageChange).toBe("50.00");
  });

  it("computes Balance Sheet with Assets = Liabilities + Equity, retained earnings, and inactive account rules", async () => {
    const { getBalanceSheet } = await import(
      "@/modules/accounting/financial-statements"
    );

    // Date-aware mock for JournalEntryModel.find
    mockJournalEntryModel.find.mockImplementation((query: { entryDate?: { $gte?: Date; $lte?: Date } }) => ({
      select: () => ({
        lean: async () => {
          const gte = query.entryDate?.$gte;
          const lte = query.entryDate?.$lte;
          // Prior FY entry: 2026-06-15 (before FY2027 start 2026-07-01)
          const priorEntry = { _id: "e-prior", date: new Date("2026-06-15") };
          // Current FY entry: 2026-08-10
          const currEntry = { _id: "e-curr", date: new Date("2026-08-10") };
          return [priorEntry, currEntry].filter((e) => {
            if (gte && e.date < gte) return false;
            if (lte && e.date > lte) return false;
            return true;
          });
        },
      }),
    }));

    mockJournalLineModel.find.mockImplementation((query: { journalEntryId: { $in: string[] } }) => ({
      lean: async () => {
        const ids = query.journalEntryId.$in;
        const lines = [];
        if (ids.includes("e-prior")) {
          // Prior period: Owner invests 1000.00 cash, Old Bank gets 100.00, Sales 200.00, Cash +200.00, Eq -100.00
          lines.push(
            { accountId: CASH_ID, debit: toDecimal128("1100.00"), credit: toDecimal128("0.00") },
            { accountId: INACTIVE_HIST_ID, debit: toDecimal128("100.00"), credit: toDecimal128("0.00") },
            { accountId: EQ_ID, debit: toDecimal128("0.00"), credit: toDecimal128("1000.00") },
            { accountId: SALES_ID, debit: toDecimal128("0.00"), credit: toDecimal128("200.00") }
          );
        }
        if (ids.includes("e-curr")) {
          // Current period: Buy equipment 300.00 via Bank Loan, Sales 500.25 (AR), COGS 150.25 (AP)
          lines.push(
            { accountId: EQUIP_ID, debit: toDecimal128("300.00"), credit: toDecimal128("0.00") },
            { accountId: LOAN_ID, debit: toDecimal128("0.00"), credit: toDecimal128("300.00") },
            { accountId: AR_ID, debit: toDecimal128("500.25"), credit: toDecimal128("0.00") },
            { accountId: SALES_ID, debit: toDecimal128("0.00"), credit: toDecimal128("500.25") },
            { accountId: COGS_ID, debit: toDecimal128("150.25"), credit: toDecimal128("0.00") },
            { accountId: AP_ID, debit: toDecimal128("0.00"), credit: toDecimal128("150.25") }
          );
        }
        return lines;
      },
    }));

    const bs = await getBalanceSheet(USER_ID, ORG_ID, new Date("2026-08-31"));

    expect(bs.isBalanced).toBe(true);
    expect(bs.difference).toBe("0.00");
    // Current assets = Cash 1100.00 + Old Bank 100.00 + AR 500.25 = 1700.25
    expect(bs.assets.totalCurrentAssets).toBe("1700.25");
    expect(bs.assets.totalNonCurrentAssets).toBe("300.00");
    expect(bs.assets.totalAssets).toBe("2000.25");
    expect(bs.liabilities.totalCurrentLiabilities).toBe("150.25");
    expect(bs.liabilities.totalNonCurrentLiabilities).toBe("300.00");
    expect(bs.equity.retainedEarnings).toBe("200.00"); // prior period net profit
    expect(bs.equity.currentPeriodNetProfitLoss).toBe("350.00"); // 500.25 - 150.25
    expect(bs.totalLiabilitiesAndEquity).toBe("2000.25");

    // Inactive account with historical balance is preserved; zero-balance inactive is excluded
    const assetIds = bs.assets.currentAssets.map((a) => a.accountId);
    expect(assetIds).toContain(INACTIVE_HIST_ID);
    expect(assetIds).not.toContain(INACTIVE_ZERO_ID);
  });

  it("computes Income Statement with Sales Returns, COGS, Gross Profit, Operating Profit, and comparison", async () => {
    const { getIncomeStatement } = await import(
      "@/modules/accounting/financial-statements"
    );

    mockJournalEntryModel.find.mockImplementation((query: { entryDate?: { $gte?: Date; $lte?: Date } }) => ({
      select: () => ({
        lean: async () => {
          const gte = query.entryDate?.$gte;
          const lte = query.entryDate?.$lte;
          const entries = [
            { _id: "prev-1", date: new Date("2026-07-15") },
            { _id: "curr-1", date: new Date("2026-08-15") },
          ];
          return entries.filter((e) => {
            if (gte && e.date < gte) return false;
            if (lte && e.date > lte) return false;
            return true;
          });
        },
      }),
    }));

    mockJournalLineModel.find.mockImplementation((query: { journalEntryId: { $in: string[] } }) => ({
      lean: async () => {
        const ids = query.journalEntryId.$in;
        if (ids.includes("curr-1")) {
          return [
            { accountId: SALES_ID, debit: toDecimal128("0.00"), credit: toDecimal128("1000.00") },
            { accountId: RETURNS_ID, debit: toDecimal128("50.00"), credit: toDecimal128("0.00") },
            { accountId: COGS_ID, debit: toDecimal128("400.00"), credit: toDecimal128("0.00") },
            { accountId: OPEX_ID, debit: toDecimal128("150.00"), credit: toDecimal128("0.00") },
          ];
        }
        if (ids.includes("prev-1")) {
          return [
            { accountId: SALES_ID, debit: toDecimal128("0.00"), credit: toDecimal128("500.00") },
            { accountId: COGS_ID, debit: toDecimal128("300.00"), credit: toDecimal128("0.00") },
          ];
        }
        return [];
      },
    }));

    const report = await getIncomeStatement(USER_ID, ORG_ID, {
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-08-31"),
      comparePrevious: true,
    });

    expect(report.current.grossRevenue).toBe("1000.00");
    expect(report.current.salesReturnsAndAllowances).toBe("50.00");
    expect(report.current.netRevenue).toBe("950.00");
    expect(report.current.costOfGoodsSold).toBe("400.00");
    expect(report.current.grossProfit).toBe("550.00");
    expect(report.current.operatingExpenses).toBe("150.00");
    expect(report.current.operatingProfit).toBe("400.00");
    expect(report.current.netProfitLoss).toBe("400.00");
    expect(report.previous?.netProfitLoss).toBe("200.00");
    expect(report.comparison?.netProfitLoss.absoluteDifference).toBe("200.00");
    expect(report.comparison?.netProfitLoss.percentageChange).toBe("100.00");
  });

  it("reconciles Indirect Cash Flow Statement with Opening and Closing Cash Balances", async () => {
    const { getCashFlowStatement } = await import(
      "@/modules/accounting/cash-flow"
    );

    mockJournalEntryModel.find.mockImplementation((query: { entryDate?: { $gte?: Date; $lte?: Date } }) => ({
      select: () => ({
        lean: async () => {
          const gte = query.entryDate?.$gte;
          const lte = query.entryDate?.$lte;
          const entries = [
            { _id: "open-1", date: new Date("2026-07-01") },
            { _id: "aug-1", date: new Date("2026-08-10") },
          ];
          return entries.filter((e) => {
            if (gte && e.date < gte) return false;
            if (lte && e.date > lte) return false;
            return true;
          });
        },
      }),
    }));

    mockJournalLineModel.find.mockImplementation((query: { journalEntryId: { $in: string[] } }) => ({
      lean: async () => {
        const ids = query.journalEntryId.$in;
        if (ids.includes("open-1")) {
          return [
            { accountId: CASH_ID, debit: toDecimal128("1000.00"), credit: toDecimal128("0.00") },
            { accountId: EQ_ID, debit: toDecimal128("0.00"), credit: toDecimal128("1000.00") },
          ];
        }
        if (ids.includes("aug-1")) {
          // Sales 600.00 (400.00 cash, 200.00 AR), Buy Equipment 250.00 cash, Bank Loan +300.00 cash
          return [
            { accountId: CASH_ID, debit: toDecimal128("400.00"), credit: toDecimal128("0.00") },
            { accountId: AR_ID, debit: toDecimal128("200.00"), credit: toDecimal128("0.00") },
            { accountId: SALES_ID, debit: toDecimal128("0.00"), credit: toDecimal128("600.00") },
            { accountId: EQUIP_ID, debit: toDecimal128("250.00"), credit: toDecimal128("0.00") },
            { accountId: CASH_ID, debit: toDecimal128("0.00"), credit: toDecimal128("250.00") },
            { accountId: CASH_ID, debit: toDecimal128("300.00"), credit: toDecimal128("0.00") },
            { accountId: LOAN_ID, debit: toDecimal128("0.00"), credit: toDecimal128("300.00") },
          ];
        }
        return [];
      },
    }));

    const cf = await getCashFlowStatement(USER_ID, ORG_ID, {
      startDate: new Date("2026-08-01"),
      endDate: new Date("2026-08-31"),
    });

    expect(cf.operatingActivities.netProfitLoss).toBe("600.00");
    expect(cf.operatingActivities.totalWorkingCapitalChanges).toBe("-200.00");
    expect(cf.operatingActivities.netCashFromOperating).toBe("400.00");
    expect(cf.investingActivities.netCashFromInvesting).toBe("-250.00");
    expect(cf.financingActivities.netCashFromFinancing).toBe("300.00");
    expect(cf.netChangeInCash).toBe("450.00");
    expect(cf.openingCashBalance).toBe("1000.00");
    expect(cf.closingCashBalance).toBe("1450.00");
    expect(cf.actualClosingCashBalance).toBe("1450.00");
    expect(cf.reconciliationDifference).toBe("0.00");
    expect(cf.isReconciled).toBe(true);
  });

  it("handles zero balances and enforces cross-tenant isolation", async () => {
    const { getBalanceSheet } = await import(
      "@/modules/accounting/financial-statements"
    );

    mockJournalEntryModel.find.mockReturnValue({
      select: () => ({ lean: async () => [] }),
    });

    const zeroBs = await getBalanceSheet(USER_ID, ORG_ID, new Date("2026-08-31"));
    expect(zeroBs.assets.totalAssets).toBe("0.00");
    expect(zeroBs.isBalanced).toBe(true);

    mockRequireOrgPermission.mockRejectedValueOnce(
      new ForbiddenError("Cross-tenant access denied", "CROSS_TENANT_ACCESS_DENIED")
    );
    await expect(
      getBalanceSheet(USER_ID, "other-org", new Date("2026-08-31"))
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
