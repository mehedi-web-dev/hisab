import { describe, expect, it } from "vitest";
import {
  JournalEntryStatus,
  decimal128ToFixed,
  isBalancedJournalLines,
  toDecimal128,
} from "@/lib/db/types";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { FiscalPeriodModel } from "@/lib/db/models/accounting/fiscal-period.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import { OrganizationAccountingSettingsModel } from "@/lib/db/models/accounting/organization-accounting-settings.model";

describe("MongoDB Accounting Models & Decimal128 Arithmetic", () => {
  it("converts monetary values to Decimal128 and formats without float drift", () => {
    const dec = toDecimal128("1250.50");
    expect(decimal128ToFixed(dec)).toBe("1250.50");
  });

  it("validates balanced double-entry journal lines using exact minor units", () => {
    expect(
      isBalancedJournalLines([
        { debit: toDecimal128("100.10"), credit: toDecimal128("0.00") },
        { debit: toDecimal128("0.20"), credit: toDecimal128("0.00") },
        { debit: toDecimal128("0.00"), credit: toDecimal128("100.30") },
      ])
    ).toBe(true);

    expect(
      isBalancedJournalLines([
        { debit: toDecimal128("100.00"), credit: toDecimal128("0.00") },
        { debit: toDecimal128("0.00"), credit: toDecimal128("99.99") },
      ])
    ).toBe(false);

    expect(isBalancedJournalLines([])).toBe(false);
  });

  it("defines tenant-isolated compound indexes across all accounting models", () => {
    const accountIndexes = AccountModel.schema.indexes();
    const periodIndexes = FiscalPeriodModel.schema.indexes();
    const entryIndexes = JournalEntryModel.schema.indexes();
    const lineIndexes = JournalLineModel.schema.indexes();
    const settingsPaths = OrganizationAccountingSettingsModel.schema.path(
      "organizationId"
    );

    expect(
      accountIndexes.some(([fields]) => fields.organizationId === 1 && fields.code === 1)
    ).toBe(true);
    expect(
      periodIndexes.some(([fields]) => fields.organizationId === 1 && fields.status === 1)
    ).toBe(true);
    expect(
      entryIndexes.some(([fields]) => fields.organizationId === 1 && fields.entryNumber === 1)
    ).toBe(true);
    expect(
      lineIndexes.some(([fields]) => fields.organizationId === 1 && fields.accountId === 1)
    ).toBe(true);
    expect(settingsPaths.options.unique).toBe(true);
  });

  it("configures JournalEntryModel with Decimal128 totals and immutable status enum", () => {
    const debitPath = JournalEntryModel.schema.path("totalDebit");
    const creditPath = JournalEntryModel.schema.path("totalCredit");
    const statusPath = JournalEntryModel.schema.path("status");

    expect(debitPath.instance).toBe("Decimal128");
    expect(creditPath.instance).toBe("Decimal128");
    expect(statusPath.options.enum).toContain(JournalEntryStatus.POSTED);
    expect(statusPath.options.enum).toContain(JournalEntryStatus.REVERSED);
  });
});
