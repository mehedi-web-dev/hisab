import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import {
  AccountType,
  JournalEntryStatus,
  decimal128ToFixed,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
} from "@/lib/db/types";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import {
  MobileHomeDashboard,
  type DashboardTransactionItem,
} from "@/components/dashboard/mobile-home-dashboard";

export default async function DashboardOverviewPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const organizationId = context.organization.id;

  await connectToDatabase();

  const [accounts, postedEntries, draftCount] = await Promise.all([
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
    JournalEntryModel.countDocuments({
      organizationId,
      status: JournalEntryStatus.DRAFT,
    }),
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
  const prevMonthDate = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)
  );
  const prevMonthKey = prevMonthDate.toISOString().slice(0, 7);

  let todayIncome = BigInt(0);
  let todayExpense = BigInt(0);
  let monthlyIncome = BigInt(0);
  let monthlyExpense = BigInt(0);
  let prevMonthlyIncome = BigInt(0);
  let prevMonthlyExpense = BigInt(0);
  let totalIncome = BigInt(0);
  let totalExpense = BigInt(0);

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
      if (mKey === prevMonthKey) prevMonthlyIncome += revNet;
      if (dayKey === todayKey) todayIncome += revNet;
    }
    if (expNet > BigInt(0)) {
      totalExpense += expNet;
      if (mKey === monthKey) monthlyExpense += expNet;
      if (mKey === prevMonthKey) prevMonthlyExpense += expNet;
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
      currency={context.organization.currency}
      draftCount={draftCount}
      metricsByPeriod={{
        today: {
          income: minorUnitsToFixed(todayIncome),
          expense: minorUnitsToFixed(todayExpense),
          balance: minorUnitsToFixed(todayIncome - todayExpense),
        },
        monthly: {
          income: minorUnitsToFixed(monthlyIncome),
          expense: minorUnitsToFixed(monthlyExpense),
          balance: minorUnitsToFixed(monthlyIncome - monthlyExpense),
        },
        total: {
          income: minorUnitsToFixed(totalIncome),
          expense: minorUnitsToFixed(totalExpense),
          balance: minorUnitsToFixed(totalIncome - totalExpense),
        },
      }}
      previousMonth={{
        income: minorUnitsToFixed(prevMonthlyIncome),
        expense: minorUnitsToFixed(prevMonthlyExpense),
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
