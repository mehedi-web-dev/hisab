import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import { OrganizationAccountingSettingsModel } from "@/lib/db/models/accounting/organization-accounting-settings.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  JournalEntryStatus,
  JournalEntryType,
  decimal128ToFixed,
  isBalancedJournalLines,
  minorUnitsToDecimal128,
  parseDecimalToMinorUnits,
  toDecimal128,
} from "@/lib/db/types";
import {
  AppError,
  ConflictError,
  NotFoundError,
} from "@/lib/security/errors";
import {
  createJournalEntrySchema,
  reverseJournalEntrySchema,
  updateDraftJournalEntrySchema,
} from "@/lib/validation/accounting";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import { resolveOpenFiscalPeriodForDate } from "./fiscal-periods";

function computeMinorUnitTotals(
  lines: Array<{ debit: string; credit: string }>
) {
  let totalDebit = BigInt(0);
  let totalCredit = BigInt(0);
  for (const line of lines) {
    totalDebit += parseDecimalToMinorUnits(line.debit);
    totalCredit += parseDecimalToMinorUnits(line.credit);
  }
  return { totalDebit, totalCredit };
}

export async function listJournalEntries(
  userId: string,
  organizationId: string,
  filters?: {
    status?: JournalEntryStatus;
    fromDate?: Date;
    toDate?: Date;
  }
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const query: Record<string, unknown> = { organizationId };
  if (filters?.status) query.status = filters.status;
  if (filters?.fromDate || filters?.toDate) {
    const dateRange: Record<string, Date> = {};
    if (filters.fromDate) dateRange.$gte = filters.fromDate;
    if (filters.toDate) dateRange.$lte = filters.toDate;
    query.entryDate = dateRange;
  }

  const entries = await JournalEntryModel.find(query)
    .sort({ entryDate: -1, createdAt: -1 })
    .lean();

  return entries.map((e) => ({
    id: e._id,
    organizationId: e.organizationId,
    entryNumber: e.entryNumber,
    entryType: e.entryType,
    entryDate: e.entryDate,
    fiscalPeriodId: e.fiscalPeriodId,
    description: e.description,
    reference: e.reference,
    status: e.status,
    totalDebit: decimal128ToFixed(e.totalDebit),
    totalCredit: decimal128ToFixed(e.totalCredit),
    postedAt: e.postedAt,
    postedByUserId: e.postedByUserId,
    reversesEntryId: e.reversesEntryId,
    reversedByEntryId: e.reversedByEntryId,
    createdAt: e.createdAt,
  }));
}

export async function getJournalEntryById(
  userId: string,
  organizationId: string,
  entryId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const entry = await JournalEntryModel.findOne({
    _id: entryId,
    organizationId,
  }).lean();

  if (!entry) {
    throw new NotFoundError("Journal entry not found in this organization.");
  }

  const lines = await JournalLineModel.find({
    organizationId,
    journalEntryId: entry._id,
  })
    .sort({ lineNumber: 1 })
    .lean();

  return {
    id: entry._id,
    organizationId: entry.organizationId,
    entryNumber: entry.entryNumber,
    entryType: entry.entryType,
    entryDate: entry.entryDate,
    fiscalPeriodId: entry.fiscalPeriodId,
    description: entry.description,
    reference: entry.reference,
    attachments: entry.attachments,
    status: entry.status,
    totalDebit: decimal128ToFixed(entry.totalDebit),
    totalCredit: decimal128ToFixed(entry.totalCredit),
    postedAt: entry.postedAt,
    postedByUserId: entry.postedByUserId,
    reversesEntryId: entry.reversesEntryId,
    reversedByEntryId: entry.reversedByEntryId,
    createdByUserId: entry.createdByUserId,
    createdAt: entry.createdAt,
    lines: lines.map((l) => ({
      id: l._id,
      accountId: l.accountId,
      lineNumber: l.lineNumber,
      description: l.description,
      debit: decimal128ToFixed(l.debit),
      credit: decimal128ToFixed(l.credit),
      currency: l.currency,
    })),
  };
}

export async function createDraftJournalEntry(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createJournalEntrySchema.parse(rawInput);

  if (!isBalancedJournalLines(input.lines)) {
    throw new AppError(
      "Journal entry is unbalanced: total debit must equal total credit and be greater than zero.",
      400,
      "UNBALANCED_JOURNAL_ENTRY"
    );
  }

  await connectToDatabase();

  if (input.idempotencyKey) {
    const existing = await JournalEntryModel.findOne({
      organizationId: context.organization.id,
      idempotencyKey: input.idempotencyKey,
    }).lean();
    if (existing) {
      return {
        id: existing._id,
        entryNumber: existing.entryNumber,
        status: existing.status,
        totalDebit: decimal128ToFixed(existing.totalDebit),
        totalCredit: decimal128ToFixed(existing.totalCredit),
        idempotentReplay: true,
      };
    }
  }

  return runInTransaction(async (session) => {
    const fiscalPeriod = await resolveOpenFiscalPeriodForDate(
      context.organization.id,
      input.entryDate,
      session
    );

    const accountIds = [...new Set(input.lines.map((l) => l.accountId))];
    const accounts = await AccountModel.find({
      _id: { $in: accountIds },
      organizationId: context.organization.id,
      isActive: true,
    })
      .session(session)
      .lean();

    if (accounts.length !== accountIds.length) {
      throw new NotFoundError(
        "One or more accounts are invalid, inactive, or belong to another organization."
      );
    }

    const { totalDebit, totalCredit } = computeMinorUnitTotals(input.lines);

    const settings = await OrganizationAccountingSettingsModel.findOneAndUpdate(
      { organizationId: context.organization.id },
      { $inc: { nextEntryNumber: 1 } },
      { session, upsert: true, returnDocument: "before" }
    ).lean();

    const seq = settings?.nextEntryNumber ?? 1;
    const prefix = settings?.entryNumberPrefix ?? "JE-";
    const entryNumber = `${prefix}${String(seq).padStart(5, "0")}`;

    const [entry] = await JournalEntryModel.create(
      [
        {
          organizationId: context.organization.id,
          entryNumber,
          entryType: JournalEntryType.STANDARD,
          entryDate: input.entryDate,
          fiscalPeriodId: fiscalPeriod._id,
          description: input.description,
          reference: input.reference ?? null,
          attachments: input.attachments,
          status: JournalEntryStatus.DRAFT,
          totalDebit: minorUnitsToDecimal128(totalDebit),
          totalCredit: minorUnitsToDecimal128(totalCredit),
          idempotencyKey: input.idempotencyKey ?? null,
          createdByUserId: userId,
        },
      ],
      { session }
    );

    await JournalLineModel.create(
      input.lines.map((line, idx) => ({
        organizationId: context.organization.id,
        journalEntryId: entry._id,
        accountId: line.accountId,
        lineNumber: idx + 1,
        description: line.description ?? null,
        debit: toDecimal128(line.debit),
        credit: toDecimal128(line.credit),
        currency: context.organization.currency,
      })),
      { session, ordered: true }
    );

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "journal_entry.draft_created",
          entityType: "JournalEntry",
          entityId: entry._id,
          metadata: {
            entryNumber: entry.entryNumber,
            totalDebit: decimal128ToFixed(entry.totalDebit),
          },
        },
      ],
      { session }
    );

    return {
      id: entry._id,
      entryNumber: entry.entryNumber,
      status: entry.status,
      totalDebit: decimal128ToFixed(entry.totalDebit),
      totalCredit: decimal128ToFixed(entry.totalCredit),
      idempotentReplay: false,
    };
  });
}

export async function updateDraftJournalEntry(
  userId: string,
  organizationId: string,
  entryId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateDraftJournalEntrySchema.parse(rawInput);

  await connectToDatabase();

  return runInTransaction(async (session) => {
    const entry = await JournalEntryModel.findOne({
      _id: entryId,
      organizationId: context.organization.id,
    }).session(session);

    if (!entry) {
      throw new NotFoundError("Journal entry not found in this organization.");
    }

    if (entry.status !== JournalEntryStatus.DRAFT) {
      throw new AppError(
        "Posted or reversed journal entries are immutable. Create a reversal entry instead.",
        400,
        "JOURNAL_ENTRY_IMMUTABLE"
      );
    }

    if (input.entryDate) {
      const fiscalPeriod = await resolveOpenFiscalPeriodForDate(
        context.organization.id,
        input.entryDate,
        session
      );
      entry.entryDate = input.entryDate;
      entry.fiscalPeriodId = fiscalPeriod._id;
    }

    if (input.description !== undefined) entry.description = input.description;
    if (input.reference !== undefined) entry.reference = input.reference;
    if (input.attachments !== undefined) entry.attachments = input.attachments;

    if (input.lines) {
      if (!isBalancedJournalLines(input.lines)) {
        throw new AppError(
          "Journal entry is unbalanced: total debit must equal total credit and be greater than zero.",
          400,
          "UNBALANCED_JOURNAL_ENTRY"
        );
      }

      const accountIds = [...new Set(input.lines.map((l) => l.accountId))];
      const accounts = await AccountModel.find({
        _id: { $in: accountIds },
        organizationId: context.organization.id,
        isActive: true,
      })
        .session(session)
        .lean();

      if (accounts.length !== accountIds.length) {
        throw new NotFoundError(
          "One or more accounts are invalid, inactive, or belong to another organization."
        );
      }

      const { totalDebit, totalCredit } = computeMinorUnitTotals(input.lines);
      entry.totalDebit = minorUnitsToDecimal128(totalDebit);
      entry.totalCredit = minorUnitsToDecimal128(totalCredit);

      await JournalLineModel.deleteMany(
        { organizationId: context.organization.id, journalEntryId: entry._id },
        { session }
      );

      await JournalLineModel.create(
        input.lines.map((line, idx) => ({
          organizationId: context.organization.id,
          journalEntryId: entry._id,
          accountId: line.accountId,
          lineNumber: idx + 1,
          description: line.description ?? null,
          debit: toDecimal128(line.debit),
          credit: toDecimal128(line.credit),
          currency: context.organization.currency,
        })),
        { session, ordered: true }
      );
    }

    await entry.save({ session });

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "journal_entry.draft_updated",
          entityType: "JournalEntry",
          entityId: entry._id,
        },
      ],
      { session }
    );

    return {
      id: entry._id,
      entryNumber: entry.entryNumber,
      status: entry.status,
      totalDebit: decimal128ToFixed(entry.totalDebit),
      totalCredit: decimal128ToFixed(entry.totalCredit),
    };
  });
}

export async function deleteDraftJournalEntry(
  userId: string,
  organizationId: string,
  entryId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );

  await connectToDatabase();

  return runInTransaction(async (session) => {
    const entry = await JournalEntryModel.findOne({
      _id: entryId,
      organizationId: context.organization.id,
    }).session(session);

    if (!entry) {
      throw new NotFoundError("Journal entry not found in this organization.");
    }

    if (entry.status !== JournalEntryStatus.DRAFT) {
      throw new AppError(
        "Posted or reversed journal entries cannot be deleted. Create a reversal entry instead.",
        400,
        "JOURNAL_ENTRY_IMMUTABLE"
      );
    }

    await JournalLineModel.deleteMany(
      { organizationId: context.organization.id, journalEntryId: entry._id },
      { session }
    );
    await JournalEntryModel.deleteOne(
      { _id: entry._id, organizationId: context.organization.id },
      { session }
    );

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "journal_entry.draft_deleted",
          entityType: "JournalEntry",
          entityId: entryId,
        },
      ],
      { session }
    );

    return { deleted: true, id: entryId };
  });
}

/**
 * Atomically posts a DRAFT journal entry inside a MongoDB transaction.
 * - Prevents duplicate posting
 * - Verifies fiscal period is OPEN
 * - Verifies all accounts are active and belong to the organization
 * - Verifies total debit === total credit
 */
export async function postJournalEntry(
  userId: string,
  organizationId: string,
  entryId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );

  await connectToDatabase();

  return runInTransaction(async (session) => {
    const entry = await JournalEntryModel.findOne({
      _id: entryId,
      organizationId: context.organization.id,
    }).session(session);

    if (!entry) {
      throw new NotFoundError("Journal entry not found in this organization.");
    }

    if (entry.status !== JournalEntryStatus.DRAFT) {
      throw new ConflictError(
        `Journal entry "${entry.entryNumber}" is already ${entry.status}.`
      );
    }

    await resolveOpenFiscalPeriodForDate(
      context.organization.id,
      entry.entryDate,
      session
    );

    const lines = await JournalLineModel.find({
      organizationId: context.organization.id,
      journalEntryId: entry._id,
    })
      .session(session)
      .lean();

    if (lines.length < 2 || !isBalancedJournalLines(lines)) {
      throw new AppError(
        "Cannot post unbalanced or incomplete journal entry.",
        400,
        "UNBALANCED_JOURNAL_ENTRY"
      );
    }

    const accountIds = [...new Set(lines.map((l) => l.accountId))];
    const activeAccounts = await AccountModel.countDocuments({
      _id: { $in: accountIds },
      organizationId: context.organization.id,
      isActive: true,
    }).session(session);

    if (activeAccounts !== accountIds.length) {
      throw new NotFoundError(
        "One or more accounts on this entry are inactive or belong to another organization."
      );
    }

    entry.status = JournalEntryStatus.POSTED;
    entry.postedAt = new Date();
    entry.postedByUserId = userId;
    await entry.save({ session });

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "journal_entry.posted",
          entityType: "JournalEntry",
          entityId: entry._id,
          metadata: {
            entryNumber: entry.entryNumber,
            totalDebit: decimal128ToFixed(entry.totalDebit),
          },
        },
      ],
      { session }
    );

    return {
      id: entry._id,
      entryNumber: entry.entryNumber,
      status: entry.status,
      postedAt: entry.postedAt,
      postedByUserId: entry.postedByUserId,
    };
  });
}

/**
 * Reverses a POSTED journal entry by creating an atomic mirror reversal entry
 * and marking the original entry as REVERSED.
 */
export async function reverseJournalEntry(
  userId: string,
  organizationId: string,
  entryId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );
  const input = reverseJournalEntrySchema.parse(rawInput);

  await connectToDatabase();

  return runInTransaction(async (session) => {
    const original = await JournalEntryModel.findOne({
      _id: entryId,
      organizationId: context.organization.id,
    }).session(session);

    if (!original) {
      throw new NotFoundError("Journal entry not found in this organization.");
    }

    if (
      original.status !== JournalEntryStatus.POSTED ||
      original.reversedByEntryId
    ) {
      throw new ConflictError(
        `Journal entry "${original.entryNumber}" cannot be reversed (status: ${original.status}).`
      );
    }

    const reversalDate = input.reversalDate ?? new Date();
    const fiscalPeriod = await resolveOpenFiscalPeriodForDate(
      context.organization.id,
      reversalDate,
      session
    );

    const originalLines = await JournalLineModel.find({
      organizationId: context.organization.id,
      journalEntryId: original._id,
    })
      .sort({ lineNumber: 1 })
      .session(session)
      .lean();

    const settings = await OrganizationAccountingSettingsModel.findOneAndUpdate(
      { organizationId: context.organization.id },
      { $inc: { nextEntryNumber: 1 } },
      { session, upsert: true, returnDocument: "before" }
    ).lean();

    const seq = settings?.nextEntryNumber ?? 1;
    const prefix = settings?.entryNumberPrefix ?? "JE-";
    const reversalNumber = `${prefix}REV-${String(seq).padStart(5, "0")}`;

    const now = new Date();
    const [reversalEntry] = await JournalEntryModel.create(
      [
        {
          organizationId: context.organization.id,
          entryNumber: reversalNumber,
          entryType: JournalEntryType.REVERSAL,
          entryDate: reversalDate,
          fiscalPeriodId: fiscalPeriod._id,
          description: `Reversal of ${original.entryNumber}: ${input.reason}`,
          reference: original.entryNumber,
          status: JournalEntryStatus.POSTED,
          totalDebit: original.totalCredit,
          totalCredit: original.totalDebit,
          postedAt: now,
          postedByUserId: userId,
          reversesEntryId: original._id,
          createdByUserId: userId,
        },
      ],
      { session }
    );

    await JournalLineModel.create(
      originalLines.map((line, idx) => ({
        organizationId: context.organization.id,
        journalEntryId: reversalEntry._id,
        accountId: line.accountId,
        lineNumber: idx + 1,
        description: `Reversal: ${line.description ?? original.description}`,
        debit: line.credit,
        credit: line.debit,
        currency: line.currency,
      })),
      { session, ordered: true }
    );

    original.status = JournalEntryStatus.REVERSED;
    original.reversedByEntryId = reversalEntry._id;
    await original.save({ session });

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "journal_entry.reversed",
          entityType: "JournalEntry",
          entityId: original._id,
          metadata: {
            originalEntryNumber: original.entryNumber,
            reversalEntryId: reversalEntry._id,
            reversalEntryNumber: reversalEntry.entryNumber,
            reason: input.reason,
          },
        },
      ],
      { session }
    );

    return {
      originalEntryId: original._id,
      originalStatus: original.status,
      reversalEntryId: reversalEntry._id,
      reversalEntryNumber: reversalEntry.entryNumber,
    };
  });
}
