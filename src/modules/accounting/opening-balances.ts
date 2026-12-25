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
import { AppError, ConflictError, NotFoundError } from "@/lib/security/errors";
import { createOpeningBalancesSchema } from "@/lib/validation/accounting";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import { resolveOpenFiscalPeriodForDate } from "./fiscal-periods";

/**
 * Posts atomic Opening Balances for a fiscal year inside a MongoDB transaction.
 * Prevents duplicate opening balance submissions for the same fiscal year.
 */
export async function postOpeningBalances(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );
  const input = createOpeningBalancesSchema.parse(rawInput);

  if (!isBalancedJournalLines(input.lines)) {
    throw new AppError(
      "Opening balances must balance: total debit must equal total credit and be greater than zero.",
      400,
      "UNBALANCED_OPENING_BALANCES"
    );
  }

  await connectToDatabase();

  if (input.idempotencyKey) {
    const existingByKey = await JournalEntryModel.findOne({
      organizationId: context.organization.id,
      idempotencyKey: input.idempotencyKey,
    }).lean();
    if (existingByKey) {
      return {
        id: existingByKey._id,
        entryNumber: existingByKey.entryNumber,
        status: existingByKey.status,
        totalDebit: decimal128ToFixed(existingByKey.totalDebit),
        totalCredit: decimal128ToFixed(existingByKey.totalCredit),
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

    const existingOpening = await JournalEntryModel.findOne({
      organizationId: context.organization.id,
      entryType: JournalEntryType.OPENING_BALANCE,
      fiscalPeriodId: fiscalPeriod._id,
      status: { $ne: JournalEntryStatus.REVERSED },
    })
      .select("_id")
      .session(session)
      .lean();

    if (existingOpening) {
      throw new ConflictError(
        `Opening balances have already been posted for fiscal period "${fiscalPeriod.name}".`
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

    let totalDebitUnits = BigInt(0);
    let totalCreditUnits = BigInt(0);
    for (const line of input.lines) {
      totalDebitUnits += parseDecimalToMinorUnits(line.debit);
      totalCreditUnits += parseDecimalToMinorUnits(line.credit);
    }

    const settings = await OrganizationAccountingSettingsModel.findOneAndUpdate(
      { organizationId: context.organization.id },
      { $inc: { nextEntryNumber: 1 } },
      { session, upsert: true, returnDocument: "before" }
    ).lean();

    const seq = settings?.nextEntryNumber ?? 1;
    const prefix = settings?.entryNumberPrefix ?? "JE-";
    const entryNumber = `${prefix}OB-${input.fiscalYear}-${String(seq).padStart(4, "0")}`;

    const now = new Date();
    const [entry] = await JournalEntryModel.create(
      [
        {
          organizationId: context.organization.id,
          entryNumber,
          entryType: JournalEntryType.OPENING_BALANCE,
          entryDate: input.entryDate,
          fiscalPeriodId: fiscalPeriod._id,
          description: input.description,
          reference: `OB-${input.fiscalYear}`,
          status: JournalEntryStatus.POSTED,
          totalDebit: minorUnitsToDecimal128(totalDebitUnits),
          totalCredit: minorUnitsToDecimal128(totalCreditUnits),
          idempotencyKey: input.idempotencyKey ?? null,
          postedAt: now,
          postedByUserId: userId,
          createdByUserId: userId,
        },
      ],
      { session }
    );

    await JournalLineModel.create(
      input.lines.map((line, index) => ({
        organizationId: context.organization.id,
        journalEntryId: entry._id,
        accountId: line.accountId,
        lineNumber: index + 1,
        description: line.description ?? input.description,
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
          action: "opening_balances.posted",
          entityType: "JournalEntry",
          entityId: entry._id,
          metadata: {
            fiscalYear: input.fiscalYear,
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
