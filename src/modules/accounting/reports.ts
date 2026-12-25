import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import {
  AccountType,
  JournalEntryStatus,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
} from "@/lib/db/types";
import { NotFoundError } from "@/lib/security/errors";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

const POSTED_STATUSES = [JournalEntryStatus.POSTED, JournalEntryStatus.REVERSED];

function isDebitNormalAccount(type: AccountType): boolean {
  return type === AccountType.ASSET || type === AccountType.EXPENSE;
}

export interface GeneralLedgerRow {
  entryId: string;
  entryNumber: string;
  entryDate: Date;
  reference: string | null;
  description: string;
  debit: string;
  credit: string;
  runningBalance: string;
}

export interface AccountGeneralLedger {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  transactions: GeneralLedgerRow[];
}

export async function getGeneralLedger(
  userId: string,
  organizationId: string,
  options?: {
    accountId?: string;
    fromDate?: Date;
    toDate?: Date;
  }
): Promise<AccountGeneralLedger[]> {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const accountQuery: Record<string, unknown> = { organizationId };
  if (options?.accountId) {
    accountQuery._id = options.accountId;
  }

  const accounts = await AccountModel.find(accountQuery)
    .sort({ code: 1 })
    .lean();

  if (options?.accountId && accounts.length === 0) {
    throw new NotFoundError("Account not found in this organization.");
  }

  if (accounts.length === 0) {
    return [];
  }

  const entryQuery: Record<string, unknown> = {
    organizationId,
    status: { $in: POSTED_STATUSES },
  };
  if (options?.toDate) {
    entryQuery.entryDate = { $lte: options.toDate };
  }

  const postedEntries = await JournalEntryModel.find(entryQuery)
    .sort({ entryDate: 1, createdAt: 1 })
    .lean();

  const entryMap = new Map(postedEntries.map((e) => [e._id, e]));
  const entryIds = postedEntries.map((e) => e._id);
  const accountIds = accounts.map((a) => a._id);

  const lines =
    entryIds.length > 0
      ? await JournalLineModel.find({
          organizationId,
          journalEntryId: { $in: entryIds },
          accountId: { $in: accountIds },
        })
          .sort({ lineNumber: 1 })
          .lean()
      : [];

  // Group lines by accountId
  const linesByAccount = new Map<string, typeof lines>();
  for (const line of lines) {
    const bucket = linesByAccount.get(line.accountId) ?? [];
    bucket.push(line);
    linesByAccount.set(line.accountId, bucket);
  }

  return accounts.map((account) => {
    const debitNormal = isDebitNormalAccount(account.type);
    const accLines = (linesByAccount.get(account._id) ?? [])
      .map((line) => ({
        line,
        entry: entryMap.get(line.journalEntryId)!,
      }))
      .filter((item) => Boolean(item.entry))
      .sort((a, b) => {
        const timeDiff =
          a.entry.entryDate.getTime() - b.entry.entryDate.getTime();
        if (timeDiff !== 0) return timeDiff;
        const createdDiff =
          a.entry.createdAt.getTime() - b.entry.createdAt.getTime();
        if (createdDiff !== 0) return createdDiff;
        return a.line.lineNumber - b.line.lineNumber;
      });

    let openingUnits = BigInt(0);
    let periodDebitUnits = BigInt(0);
    let periodCreditUnits = BigInt(0);
    let runningUnits = BigInt(0);
    const transactions: GeneralLedgerRow[] = [];

    for (const { line, entry } of accLines) {
      const debitUnits = parseDecimalToMinorUnits(line.debit);
      const creditUnits = parseDecimalToMinorUnits(line.credit);
      const delta = debitNormal
        ? debitUnits - creditUnits
        : creditUnits - debitUnits;

      if (options?.fromDate && entry.entryDate < options.fromDate) {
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

    const closingUnits = openingUnits + (debitNormal
      ? periodDebitUnits - periodCreditUnits
      : periodCreditUnits - periodDebitUnits);

    return {
      accountId: account._id,
      accountCode: account.code,
      accountName: account.name,
      accountType: account.type,
      openingBalance: minorUnitsToFixed(openingUnits),
      totalDebit: minorUnitsToFixed(periodDebitUnits),
      totalCredit: minorUnitsToFixed(periodCreditUnits),
      closingBalance: minorUnitsToFixed(closingUnits),
      transactions,
    };
  });
}

export interface TrialBalanceRow {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: AccountType;
  debitBalance: string;
  creditBalance: string;
}

export interface TrialBalanceReport {
  organizationId: string;
  asOfDate: Date;
  rows: TrialBalanceRow[];
  totalDebit: string;
  totalCredit: string;
  difference: string;
  isBalanced: boolean;
}

export async function getTrialBalance(
  userId: string,
  organizationId: string,
  asOfDate = new Date()
): Promise<TrialBalanceReport> {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const [accounts, postedEntries] = await Promise.all([
    AccountModel.find({ organizationId }).sort({ code: 1 }).lean(),
    JournalEntryModel.find({
      organizationId,
      status: { $in: POSTED_STATUSES },
      entryDate: { $lte: asOfDate },
    })
      .select("_id")
      .lean(),
  ]);

  const entryIds = postedEntries.map((e) => e._id);
  const lines =
    entryIds.length > 0
      ? await JournalLineModel.find({
          organizationId,
          journalEntryId: { $in: entryIds },
        }).lean()
      : [];

  const totalsByAccount = new Map<
    string,
    { debit: bigint; credit: bigint }
  >();

  for (const line of lines) {
    const current = totalsByAccount.get(line.accountId) ?? {
      debit: BigInt(0),
      credit: BigInt(0),
    };
    current.debit += parseDecimalToMinorUnits(line.debit);
    current.credit += parseDecimalToMinorUnits(line.credit);
    totalsByAccount.set(line.accountId, current);
  }

  let grandTotalDebit = BigInt(0);
  let grandTotalCredit = BigInt(0);
  const rows: TrialBalanceRow[] = [];

  for (const account of accounts) {
    const totals = totalsByAccount.get(account._id);
    if (!totals) continue;

    const net = totals.debit - totals.credit;
    if (net === BigInt(0)) continue;

    const debitUnits = net > BigInt(0) ? net : BigInt(0);
    const creditUnits = net < BigInt(0) ? -net : BigInt(0);

    grandTotalDebit += debitUnits;
    grandTotalCredit += creditUnits;

    rows.push({
      accountId: account._id,
      accountCode: account.code,
      accountName: account.name,
      accountType: account.type,
      debitBalance: minorUnitsToFixed(debitUnits),
      creditBalance: minorUnitsToFixed(creditUnits),
    });
  }

  const differenceUnits = grandTotalDebit - grandTotalCredit;

  return {
    organizationId,
    asOfDate,
    rows,
    totalDebit: minorUnitsToFixed(grandTotalDebit),
    totalCredit: minorUnitsToFixed(grandTotalCredit),
    difference: minorUnitsToFixed(differenceUnits),
    isBalanced: differenceUnits === BigInt(0),
  };
}
