import type { ClientSession } from "mongoose";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import { OrganizationAccountingSettingsModel } from "@/lib/db/models/accounting/organization-accounting-settings.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  JournalEntryStatus,
  JournalEntryType,
  minorUnitsToDecimal128,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
  toDecimal128,
} from "@/lib/db/types";
import { AppError, ConflictError, NotFoundError } from "@/lib/security/errors";
import { resolveOpenFiscalPeriodForDate } from "@/modules/accounting/fiscal-periods";

const POSTED_STATUSES = [JournalEntryStatus.POSTED, JournalEntryStatus.REVERSED];

export type SubledgerPartyType = "CUSTOMER" | "VENDOR";

export interface PartyStatementRow {
  entryId: string;
  entryNumber: string;
  entryDate: Date;
  reference: string | null;
  description: string;
  debit: string;
  credit: string;
  runningBalance: string;
}

export interface PartyStatement {
  organizationId: string;
  partyType: SubledgerPartyType;
  partyId: string;
  partyCode: string;
  partyName: string;
  currency: string;
  fromDate: Date | null;
  toDate: Date | null;
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  transactions: PartyStatementRow[];
}

/**
 * Posts a Customer (AR) or Vendor (AP) opening balance atomically into the General Ledger
 * inside the caller's MongoDB transaction session.
 */
export async function postPartyOpeningBalanceInSession(params: {
  session: ClientSession;
  organizationId: string;
  actorUserId: string;
  currency: string;
  partyType: SubledgerPartyType;
  partyId: string;
  partyCode: string;
  partyName: string;
  amount: string;
  entryDate: Date;
  idempotencyKey?: string;
}): Promise<{ entryId: string; entryNumber: string }> {
  const amountUnits = parseDecimalToMinorUnits(params.amount);
  if (amountUnits <= BigInt(0)) {
    throw new AppError(
      "Opening balance amount must be greater than zero.",
      400,
      "INVALID_OPENING_BALANCE"
    );
  }

  if (params.idempotencyKey) {
    const existingByKey = await JournalEntryModel.findOne({
      organizationId: params.organizationId,
      idempotencyKey: params.idempotencyKey,
    })
      .session(params.session)
      .lean();
    if (existingByKey) {
      throw new ConflictError(
        `Duplicate opening balance submission detected (idempotencyKey: ${params.idempotencyKey}).`
      );
    }
  }

  const fiscalPeriod = await resolveOpenFiscalPeriodForDate(
    params.organizationId,
    params.entryDate,
    params.session
  );

  const subledgerAccountCode = params.partyType === "CUSTOMER" ? "1100" : "2010";
  const subledgerSubcategory =
    params.partyType === "CUSTOMER" ? "RECEIVABLES" : "PAYABLES";

  const [controlAccount, openingEquityAccount] = await Promise.all([
    AccountModel.findOne({
      organizationId: params.organizationId,
      isActive: true,
      $or: [
        { code: subledgerAccountCode },
        { subcategory: subledgerSubcategory },
      ],
    })
      .session(params.session)
      .lean(),
    AccountModel.findOne({
      organizationId: params.organizationId,
      isActive: true,
      $or: [{ code: "3900" }, { subcategory: "OPENING_BALANCE" }],
    })
      .session(params.session)
      .lean(),
  ]);

  if (!controlAccount || !openingEquityAccount) {
    throw new NotFoundError(
      `Required control account (${subledgerAccountCode}) or Opening Balance Equity (3900) not found in organization.`
    );
  }

  const settings = await OrganizationAccountingSettingsModel.findOneAndUpdate(
    { organizationId: params.organizationId },
    { $inc: { nextEntryNumber: 1 } },
    { session: params.session, upsert: true, returnDocument: "before" }
  ).lean();

  const seq = settings?.nextEntryNumber ?? 1;
  const prefix = settings?.entryNumberPrefix ?? "JE-";
  const tag = params.partyType === "CUSTOMER" ? "CUST-OB" : "VEND-OB";
  const entryNumber = `${prefix}${tag}-${String(seq).padStart(5, "0")}`;
  const description = `Opening Balance — ${params.partyCode} (${params.partyName})`;
  const amountDecimal = minorUnitsToDecimal128(amountUnits);
  const zeroDecimal = toDecimal128("0.0000");

  const [entry] = await JournalEntryModel.create(
    [
      {
        organizationId: params.organizationId,
        entryNumber,
        entryType: JournalEntryType.OPENING_BALANCE,
        entryDate: params.entryDate,
        fiscalPeriodId: fiscalPeriod._id,
        description,
        reference: params.partyCode,
        status: JournalEntryStatus.POSTED,
        totalDebit: amountDecimal,
        totalCredit: amountDecimal,
        idempotencyKey: params.idempotencyKey ?? null,
        postedAt: new Date(),
        postedByUserId: params.actorUserId,
        createdByUserId: params.actorUserId,
      },
    ],
    { session: params.session }
  );

  const lines =
    params.partyType === "CUSTOMER"
      ? [
          {
            organizationId: params.organizationId,
            journalEntryId: entry._id,
            accountId: controlAccount._id,
            customerId: params.partyId,
            vendorId: null,
            lineNumber: 1,
            description,
            debit: amountDecimal,
            credit: zeroDecimal,
            currency: params.currency,
          },
          {
            organizationId: params.organizationId,
            journalEntryId: entry._id,
            accountId: openingEquityAccount._id,
            customerId: null,
            vendorId: null,
            lineNumber: 2,
            description,
            debit: zeroDecimal,
            credit: amountDecimal,
            currency: params.currency,
          },
        ]
      : [
          {
            organizationId: params.organizationId,
            journalEntryId: entry._id,
            accountId: openingEquityAccount._id,
            customerId: null,
            vendorId: null,
            lineNumber: 1,
            description,
            debit: amountDecimal,
            credit: zeroDecimal,
            currency: params.currency,
          },
          {
            organizationId: params.organizationId,
            journalEntryId: entry._id,
            accountId: controlAccount._id,
            customerId: null,
            vendorId: params.partyId,
            lineNumber: 2,
            description,
            debit: zeroDecimal,
            credit: amountDecimal,
            currency: params.currency,
          },
        ];

  await JournalLineModel.create(lines, {
    session: params.session,
    ordered: true,
  });

  await AuditLogModel.create(
    [
      {
        organizationId: params.organizationId,
        actorUserId: params.actorUserId,
        action:
          params.partyType === "CUSTOMER"
            ? "customer.opening_balance_posted"
            : "vendor.opening_balance_posted",
        entityType: params.partyType === "CUSTOMER" ? "Customer" : "Vendor",
        entityId: params.partyId,
        metadata: {
          entryId: entry._id,
          entryNumber: entry.entryNumber,
          amount: minorUnitsToFixed(amountUnits),
        },
      },
    ],
    { session: params.session }
  );

  return { entryId: entry._id, entryNumber: entry.entryNumber };
}

/**
 * Computes authoritative outstanding balances for a list of Customers or Vendors
 * directly from posted General Ledger JournalLines.
 */
export async function getPartyOutstandingBalancesMap(
  organizationId: string,
  partyType: SubledgerPartyType,
  partyIds: string[]
): Promise<Map<string, string>> {
  const balances = new Map<string, bigint>();
  for (const id of partyIds) {
    balances.set(id, BigInt(0));
  }

  if (partyIds.length === 0) {
    return new Map();
  }

  const partyField = partyType === "CUSTOMER" ? "customerId" : "vendorId";
  const lines = await JournalLineModel.find({
    organizationId,
    [partyField]: { $in: partyIds },
  }).lean();

  if (lines.length === 0) {
    const out = new Map<string, string>();
    for (const id of partyIds) out.set(id, "0.00");
    return out;
  }

  const entryIds = [...new Set(lines.map((l) => l.journalEntryId))];
  const postedEntries = await JournalEntryModel.find({
    _id: { $in: entryIds },
    organizationId,
    status: { $in: POSTED_STATUSES },
  })
    .select("_id")
    .lean();

  const postedEntrySet = new Set(postedEntries.map((e) => e._id));

  for (const line of lines) {
    if (!postedEntrySet.has(line.journalEntryId)) continue;
    const partyId = partyType === "CUSTOMER" ? line.customerId : line.vendorId;
    if (!partyId) continue;

    const debit = parseDecimalToMinorUnits(line.debit);
    const credit = parseDecimalToMinorUnits(line.credit);
    const delta = partyType === "CUSTOMER" ? debit - credit : credit - debit;
    balances.set(partyId, (balances.get(partyId) ?? BigInt(0)) + delta);
  }

  const formatted = new Map<string, string>();
  for (const [id, units] of balances.entries()) {
    formatted.set(id, minorUnitsToFixed(units));
  }
  return formatted;
}

/**
 * Generates an authoritative Customer or Vendor Statement from posted GL transactions.
 */
export async function buildPartyStatement(params: {
  organizationId: string;
  partyType: SubledgerPartyType;
  partyId: string;
  partyCode: string;
  partyName: string;
  currency: string;
  fromDate?: Date;
  toDate?: Date;
}): Promise<PartyStatement> {
  const partyField = params.partyType === "CUSTOMER" ? "customerId" : "vendorId";
  const lines = await JournalLineModel.find({
    organizationId: params.organizationId,
    [partyField]: params.partyId,
  }).lean();

  const entryIds = [...new Set(lines.map((l) => l.journalEntryId))];
  const entryQuery: Record<string, unknown> = {
    _id: { $in: entryIds },
    organizationId: params.organizationId,
    status: { $in: POSTED_STATUSES },
  };
  if (params.toDate) {
    entryQuery.entryDate = { $lte: params.toDate };
  }

  const postedEntries =
    entryIds.length > 0
      ? await JournalEntryModel.find(entryQuery)
          .sort({ entryDate: 1, createdAt: 1 })
          .lean()
      : [];

  const entryMap = new Map(postedEntries.map((e) => [e._id, e]));

  const sortedItems = lines
    .map((line) => ({
      line,
      entry: entryMap.get(line.journalEntryId),
    }))
    .filter(
      (item): item is { line: (typeof lines)[number]; entry: NonNullable<typeof item.entry> } =>
        Boolean(item.entry)
    )
    .sort((a, b) => {
      const dateDiff =
        a.entry.entryDate.getTime() - b.entry.entryDate.getTime();
      if (dateDiff !== 0) return dateDiff;
      const createdDiff =
        a.entry.createdAt.getTime() - b.entry.createdAt.getTime();
      if (createdDiff !== 0) return createdDiff;
      return a.line.lineNumber - b.line.lineNumber;
    });

  let openingUnits = BigInt(0);
  let periodDebitUnits = BigInt(0);
  let periodCreditUnits = BigInt(0);
  let runningUnits = BigInt(0);
  const transactions: PartyStatementRow[] = [];

  for (const { line, entry } of sortedItems) {
    const debitUnits = parseDecimalToMinorUnits(line.debit);
    const creditUnits = parseDecimalToMinorUnits(line.credit);
    const delta =
      params.partyType === "CUSTOMER"
        ? debitUnits - creditUnits
        : creditUnits - debitUnits;

    if (params.fromDate && entry.entryDate < params.fromDate) {
      openingUnits += delta;
      runningUnits = openingUnits;
      continue;
    }

    if (transactions.length === 0) {
      runningUnits = openingUnits;
    }

    runningUnits += delta;
    periodDebitUnits += debitUnits;
    periodCreditUnits += creditUnits;

    transactions.push({
      entryId: entry._id,
      entryNumber: entry.entryNumber,
      entryDate: entry.entryDate,
      reference: entry.reference,
      description: line.description ?? entry.description,
      debit: minorUnitsToFixed(debitUnits),
      credit: minorUnitsToFixed(creditUnits),
      runningBalance: minorUnitsToFixed(runningUnits),
    });
  }

  const closingUnits =
    openingUnits +
    (params.partyType === "CUSTOMER"
      ? periodDebitUnits - periodCreditUnits
      : periodCreditUnits - periodDebitUnits);

  return {
    organizationId: params.organizationId,
    partyType: params.partyType,
    partyId: params.partyId,
    partyCode: params.partyCode,
    partyName: params.partyName,
    currency: params.currency,
    fromDate: params.fromDate ?? null,
    toDate: params.toDate ?? null,
    openingBalance: minorUnitsToFixed(openingUnits),
    totalDebit: minorUnitsToFixed(periodDebitUnits),
    totalCredit: minorUnitsToFixed(periodCreditUnits),
    closingBalance: minorUnitsToFixed(closingUnits),
    transactions,
  };
}
