import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import { CustomerModel } from "@/lib/db/models/parties/customer.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import {
  AccountType,
  JournalEntryStatus,
  decimal128ToFixed,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
} from "@/lib/db/types";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getPartyOutstandingBalancesMap } from "@/modules/parties/subledger";
import {
  MobileHomeDashboard,
  type DashboardTransactionItem,
} from "@/components/dashboard/mobile-home-dashboard";

export default async function DashboardOverviewPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const organizationId = context.organization.id;

  await connectToDatabase();

  const [accounts, postedEntries, customers, vendors] = await Promise.all([
    AccountModel.find({ organizationId, isActive: true })
      .select("_id code name type category")
      .sort({ code: 1 })
      .lean(),
    JournalEntryModel.find({
      organizationId,
      status: JournalEntryStatus.POSTED,
    })
      .select("_id entryNumber entryDate description reference")
      .sort({ entryDate: -1, createdAt: -1 })
      .limit(200)
      .lean(),
    CustomerModel.find({ organizationId }).select("_id").lean(),
    VendorModel.find({ organizationId }).select("_id").lean(),
  ]);

  const entryIds = postedEntries.map((e) => e._id);
  const lines = entryIds.length
    ? await JournalLineModel.find({
        organizationId,
        journalEntryId: { $in: entryIds },
      })
        .select("journalEntryId accountId debit credit")
        .lean()
    : [];

  const [customerBalances, vendorBalances] = await Promise.all([
    getPartyOutstandingBalancesMap(
      organizationId,
      "CUSTOMER",
      customers.map((c) => c._id)
    ),
    getPartyOutstandingBalancesMap(
      organizationId,
      "VENDOR",
      vendors.map((v) => v._id)
    ),
  ]);

  let totalReceivablesUnits = BigInt(0);
  for (const val of customerBalances.values()) {
    totalReceivablesUnits += parseDecimalToMinorUnits(val);
  }

  let totalPayablesUnits = BigInt(0);
  for (const val of vendorBalances.values()) {
    totalPayablesUnits += parseDecimalToMinorUnits(val);
  }

  const accountMap = new Map(
    accounts.map((a) => [
      a._id,
      { id: a._id, code: a.code, name: a.name, type: a.type, category: a.category },
    ])
  );

  const linesByEntry = new Map<string, typeof lines>();
  for (const line of lines) {
    const arr = linesByEntry.get(line.journalEntryId) ?? [];
    arr.push(line);
    linesByEntry.set(line.journalEntryId, arr);
  }

  const now = new Date();
  const todayKey = now.toISOString().slice(0, 10);
  const monthKey = now.toISOString().slice(0, 7);

  let cashUnits = BigInt(0);
  let todayIncome = BigInt(0);
  let todayExpense = BigInt(0);
  let monthlyIncome = BigInt(0);
  let monthlyExpense = BigInt(0);
  let totalIncome = BigInt(0);
  let totalExpense = BigInt(0);

  // Sum cash/bank asset accounts across all posted lines
  const allPostedLines = await JournalLineModel.aggregate<{
    _id: string;
    debitSum: string | number | null;
    creditSum: string | number | null;
  }>([
    { $match: { organizationId } },
    {
      $lookup: {
        from: "journal_entries",
        localField: "journalEntryId",
        foreignField: "_id",
        as: "entry",
      },
    },
    { $unwind: "$entry" },
    { $match: { "entry.status": JournalEntryStatus.POSTED } },
    {
      $group: {
        _id: "$accountId",
        debitSum: { $sum: "$debit" },
        creditSum: { $sum: "$credit" },
      },
    },
  ]);

  for (const row of allPostedLines) {
    const acc = accountMap.get(row._id);
    if (!acc || acc.type !== AccountType.ASSET) continue;
    const isCashLike =
      acc.category?.toUpperCase().includes("CASH") ||
      acc.category?.toUpperCase().includes("BANK") ||
      acc.name.toLowerCase().includes("cash") ||
      acc.name.toLowerCase().includes("bank");
    if (isCashLike) {
      const dr = parseDecimalToMinorUnits(decimal128ToFixed(row.debitSum));
      const cr = parseDecimalToMinorUnits(decimal128ToFixed(row.creditSum));
      cashUnits += dr - cr;
    }
  }

  const transactions: DashboardTransactionItem[] = [];

  for (const entry of postedEntries) {
    const entryLines = linesByEntry.get(entry._id) ?? [];
    const entryIso = entry.entryDate.toISOString();
    const dayKey = entryIso.slice(0, 10);
    const mKey = entryIso.slice(0, 7);

    let revNet = BigInt(0);
    let expNet = BigInt(0);
    let totalDr = BigInt(0);
    let primaryRevAcc: { id: string; name: string } | null = null;
    let primaryExpAcc: { id: string; name: string } | null = null;
    let fallbackAcc: { id: string; name: string } | null = null;

    for (const line of entryLines) {
      const acc = accountMap.get(line.accountId);
      const dr = parseDecimalToMinorUnits(decimal128ToFixed(line.debit));
      const cr = parseDecimalToMinorUnits(decimal128ToFixed(line.credit));
      totalDr += dr;

      if (acc) {
        if (!fallbackAcc) fallbackAcc = { id: acc.id, name: acc.name };
        if (acc.type === AccountType.REVENUE) {
          revNet += cr - dr;
          if (!primaryRevAcc) primaryRevAcc = { id: acc.id, name: acc.name };
        } else if (acc.type === AccountType.EXPENSE) {
          expNet += dr - cr;
          if (!primaryExpAcc) primaryExpAcc = { id: acc.id, name: acc.name };
        }
      }
    }

    if (revNet > BigInt(0)) {
      totalIncome += revNet;
      if (mKey === monthKey) monthlyIncome += revNet;
      if (dayKey === todayKey) todayIncome += revNet;
    }
    if (expNet > BigInt(0)) {
      totalExpense += expNet;
      if (mKey === monthKey) monthlyExpense += expNet;
      if (dayKey === todayKey) todayExpense += expNet;
    }

    const kind: DashboardTransactionItem["kind"] =
      revNet > BigInt(0) && revNet >= expNet
        ? "INCOME"
        : expNet > BigInt(0)
          ? "EXPENSE"
          : "OTHER";

    const chosenAcc =
      kind === "INCOME"
        ? primaryRevAcc ?? fallbackAcc
        : kind === "EXPENSE"
          ? primaryExpAcc ?? fallbackAcc
          : fallbackAcc;

    const amountUnits =
      kind === "INCOME" ? revNet : kind === "EXPENSE" ? expNet : totalDr;

    transactions.push({
      id: entry._id,
      entryNumber: entry.entryNumber,
      entryDate: entryIso,
      description: entry.description,
      reference: entry.reference ?? null,
      kind,
      amount: minorUnitsToFixed(amountUnits),
      categoryId: chosenAcc?.id ?? null,
      categoryName: chosenAcc?.name ?? entry.entryNumber,
    });
  }

  return (
    <MobileHomeDashboard
      organizationId={organizationId}
      organizationName={context.organization.name}
      currency={context.organization.currency}
      cashBalance={minorUnitsToFixed(cashUnits)}
      totalReceivables={minorUnitsToFixed(totalReceivablesUnits)}
      totalPayables={minorUnitsToFixed(totalPayablesUnits)}
      metricsByPeriod={{
        today: {
          income: minorUnitsToFixed(todayIncome),
          expense: minorUnitsToFixed(todayExpense),
        },
        monthly: {
          income: minorUnitsToFixed(monthlyIncome),
          expense: minorUnitsToFixed(monthlyExpense),
        },
        total: {
          income: minorUnitsToFixed(totalIncome),
          expense: minorUnitsToFixed(totalExpense),
        },
      }}
      transactions={transactions}
      accounts={accounts.map((a) => ({
        id: a._id,
        code: a.code,
        name: a.name,
        type: a.type,
      }))}
      canCreateTransaction={hasPermission(context.role, "accounting:write")}
      canApproveTransaction={hasPermission(context.role, "accounting:approve")}
    />
  );
}
