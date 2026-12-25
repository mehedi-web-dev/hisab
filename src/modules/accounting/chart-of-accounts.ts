import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { OrganizationAccountingSettingsModel } from "@/lib/db/models/accounting/organization-accounting-settings.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { AccountType } from "@/lib/db/types";
import { ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createAccountSchema,
  updateAccountSchema,
} from "@/lib/validation/accounting";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

export interface DefaultAccountTemplateItem {
  code: string;
  name: string;
  type: AccountType;
  category: string;
  subcategory: string | null;
  isSystem: boolean;
}

export const DEFAULT_CHART_OF_ACCOUNTS: DefaultAccountTemplateItem[] = [
  { code: "1010", name: "Cash on Hand", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "CASH", isSystem: true },
  { code: "1020", name: "Bank Accounts", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "BANK", isSystem: true },
  { code: "1100", name: "Accounts Receivable", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "RECEIVABLES", isSystem: true },
  { code: "1200", name: "Inventory", type: AccountType.ASSET, category: "CURRENT_ASSET", subcategory: "INVENTORY", isSystem: false },
  { code: "1500", name: "Property & Equipment", type: AccountType.ASSET, category: "FIXED_ASSET", subcategory: "EQUIPMENT", isSystem: false },
  { code: "2010", name: "Accounts Payable", type: AccountType.LIABILITY, category: "CURRENT_LIABILITY", subcategory: "PAYABLES", isSystem: true },
  { code: "2100", name: "Accrued Liabilities", type: AccountType.LIABILITY, category: "CURRENT_LIABILITY", subcategory: "ACCRUALS", isSystem: false },
  { code: "3010", name: "Owner's Equity", type: AccountType.EQUITY, category: "EQUITY", subcategory: "CAPITAL", isSystem: true },
  { code: "3020", name: "Retained Earnings", type: AccountType.EQUITY, category: "EQUITY", subcategory: "RETAINED_EARNINGS", isSystem: true },
  { code: "3900", name: "Opening Balance Equity", type: AccountType.EQUITY, category: "EQUITY", subcategory: "OPENING_BALANCE", isSystem: true },
  { code: "4010", name: "Sales Revenue", type: AccountType.REVENUE, category: "OPERATING_REVENUE", subcategory: "SALES", isSystem: true },
  { code: "4020", name: "Service Revenue", type: AccountType.REVENUE, category: "OPERATING_REVENUE", subcategory: "SERVICES", isSystem: false },
  { code: "5010", name: "Cost of Goods Sold", type: AccountType.EXPENSE, category: "COST_OF_SALES", subcategory: "COGS", isSystem: false },
  { code: "5100", name: "Operating Expenses", type: AccountType.EXPENSE, category: "OPERATING_EXPENSE", subcategory: "GENERAL", isSystem: true },
  { code: "5200", name: "Salaries & Wages", type: AccountType.EXPENSE, category: "OPERATING_EXPENSE", subcategory: "PAYROLL", isSystem: false },
  { code: "5300", name: "Rent & Utilities", type: AccountType.EXPENSE, category: "OPERATING_EXPENSE", subcategory: "FACILITIES", isSystem: false },
];

/**
 * Seeds a default Chart of Accounts and OrganizationAccountingSettings for an organization.
 * Idempotent: skips if accounts already exist for this organization.
 */
export async function initializeOrganizationChartOfAccounts(
  organizationId: string,
  currency: string,
  fiscalYearStartMonth = 7,
  session?: ClientSession
) {
  await connectToDatabase();

  const existingCount = await AccountModel.countDocuments({
    organizationId,
  }).session(session ?? null);

  if (existingCount === 0) {
    await AccountModel.create(
      DEFAULT_CHART_OF_ACCOUNTS.map((item) => ({
        organizationId,
        code: item.code,
        name: item.name,
        type: item.type,
        category: item.category,
        subcategory: item.subcategory,
        currency,
        isSystem: item.isSystem,
        isActive: true,
      })),
      { session, ordered: true }
    );
  }

  const existingSettings = await OrganizationAccountingSettingsModel.findOne({
    organizationId,
  })
    .session(session ?? null)
    .lean();

  if (!existingSettings) {
    const [cashAcc, retainedAcc] = await Promise.all([
      AccountModel.findOne({ organizationId, code: "1010" })
        .select("_id")
        .session(session ?? null)
        .lean(),
      AccountModel.findOne({ organizationId, code: "3020" })
        .select("_id")
        .session(session ?? null)
        .lean(),
    ]);

    await OrganizationAccountingSettingsModel.create(
      [
        {
          organizationId,
          baseCurrency: currency,
          fiscalYearStartMonth,
          defaultCashAccountId: cashAcc?._id ?? null,
          retainedEarningsAccountId: retainedAcc?._id ?? null,
          entryNumberPrefix: "JE-",
          nextEntryNumber: 1,
        },
      ],
      { session }
    );
  }
}

export async function listAccounts(
  userId: string,
  organizationId: string,
  filters?: { type?: AccountType; activeOnly?: boolean }
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const query: Record<string, unknown> = { organizationId };
  if (filters?.type) query.type = filters.type;
  if (filters?.activeOnly) query.isActive = true;

  const accounts = await AccountModel.find(query)
    .sort({ code: 1 })
    .lean();

  return accounts.map((acc) => ({
    id: acc._id,
    organizationId: acc.organizationId,
    code: acc.code,
    name: acc.name,
    type: acc.type,
    category: acc.category,
    subcategory: acc.subcategory,
    cashFlowCategory: acc.cashFlowCategory ?? null,
    parentAccountId: acc.parentAccountId,
    currency: acc.currency,
    isSystem: acc.isSystem,
    isActive: acc.isActive,
    description: acc.description,
    createdAt: acc.createdAt,
  }));
}

export async function createAccount(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createAccountSchema.parse(rawInput);

  await connectToDatabase();

  const duplicate = await AccountModel.findOne({
    organizationId: context.organization.id,
    code: input.code,
  })
    .select("_id")
    .lean();

  if (duplicate) {
    throw new ConflictError(
      `Account code "${input.code}" already exists in this organization.`
    );
  }

  if (input.parentAccountId) {
    const parent = await AccountModel.findOne({
      _id: input.parentAccountId,
      organizationId: context.organization.id,
    })
      .select("_id")
      .lean();

    if (!parent) {
      throw new NotFoundError(
        "Parent account not found in this organization."
      );
    }
  }

  const account = await AccountModel.create({
    organizationId: context.organization.id,
    code: input.code,
    name: input.name,
    type: input.type,
    category: input.category,
    subcategory: input.subcategory ?? null,
    cashFlowCategory: input.cashFlowCategory ?? null,
    parentAccountId: input.parentAccountId ?? null,
    currency: input.currency ?? context.organization.currency,
    isSystem: false,
    isActive: true,
    description: input.description ?? null,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "account.created",
    entityType: "Account",
    entityId: account._id,
    metadata: { code: account.code, name: account.name, type: account.type },
  });

  return {
    id: account._id,
    organizationId: account.organizationId,
    code: account.code,
    name: account.name,
    type: account.type,
    category: account.category,
    subcategory: account.subcategory,
    parentAccountId: account.parentAccountId,
    currency: account.currency,
    isSystem: account.isSystem,
    isActive: account.isActive,
    description: account.description,
  };
}

export async function updateAccount(
  userId: string,
  organizationId: string,
  accountId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateAccountSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await AccountModel.findOne({
    _id: accountId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Account not found in this organization.");
  }

  if (input.parentAccountId) {
    const parent = await AccountModel.findOne({
      _id: input.parentAccountId,
      organizationId: context.organization.id,
    })
      .select("_id")
      .lean();
    if (!parent) {
      throw new NotFoundError(
        "Parent account not found in this organization."
      );
    }
  }

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.category !== undefined) updates.category = input.category;
  if (input.subcategory !== undefined) updates.subcategory = input.subcategory;
  if (input.cashFlowCategory !== undefined) {
    updates.cashFlowCategory = input.cashFlowCategory;
  }
  if (input.parentAccountId !== undefined) {
    updates.parentAccountId = input.parentAccountId;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;
  if (input.description !== undefined) updates.description = input.description;

  const updated = await AccountModel.findOneAndUpdate(
    { _id: accountId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "account.updated",
    entityType: "Account",
    entityId: accountId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  return updated
    ? {
        id: updated._id,
        organizationId: updated.organizationId,
        code: updated.code,
        name: updated.name,
        type: updated.type,
        category: updated.category,
        subcategory: updated.subcategory,
        parentAccountId: updated.parentAccountId,
        currency: updated.currency,
        isSystem: updated.isSystem,
        isActive: updated.isActive,
        description: updated.description,
      }
    : null;
}
