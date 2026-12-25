import { getTranslations } from "next-intl/server";
import {
  CalendarRange,
  CheckCircle2,
  FileSpreadsheet,
  FolderTree,
  Scale,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { FiscalPeriodStatus, JournalEntryStatus } from "@/lib/db/types";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listAccounts } from "@/modules/accounting/chart-of-accounts";
import { listFiscalPeriods } from "@/modules/accounting/fiscal-periods";
import { listJournalEntries } from "@/modules/accounting/journal-entries";
import { getTrialBalance } from "@/modules/accounting/reports";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function AccountingOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("accounting.overview");
  const tCommon = await getTranslations("accounting.common");
  const tStatuses = await getTranslations("accounting.entryStatuses");

  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const orgId = context.organization.id;
  const canWrite = hasPermission(context.role, "accounting:write");

  const [accounts, periods, trialBalance, postedEntries] = await Promise.all([
    listAccounts(user.id, orgId),
    listFiscalPeriods(user.id, orgId),
    getTrialBalance(user.id, orgId),
    listJournalEntries(user.id, orgId, { status: JournalEntryStatus.POSTED }),
  ]);

  const activeAccountCount = accounts.filter((a) => a.isActive).length;
  const currentOpenPeriod =
    periods.find((p) => p.status === FiscalPeriodStatus.OPEN) ?? null;
  const recentPosted = postedEntries.slice(0, 5);

  const dateFormatter = new Intl.DateTimeFormat(
    locale === "bn" ? "bn-BD" : "en-US",
    { dateStyle: "medium" }
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("subtitle", { org: context.organization.name })}
        </p>
      </div>

      {/* Real Accounting KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("totalAccounts")}
            </CardTitle>
            <FolderTree className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-slate-900">
              {accounts.length}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {t("activeAccountsCount", { count: activeAccountCount })}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("currentPeriod")}
            </CardTitle>
            <CalendarRange className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold text-slate-900">
              {currentOpenPeriod ? currentOpenPeriod.name : t("noOpenPeriod")}
            </div>
            {currentOpenPeriod && (
              <p className="mt-1 text-xs text-slate-500">
                {dateFormatter.format(new Date(currentOpenPeriod.startDate))} –{" "}
                {dateFormatter.format(new Date(currentOpenPeriod.endDate))}
              </p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("totalDebit")} / {t("totalCredit")}
            </CardTitle>
            <FileSpreadsheet className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold text-slate-900 tabular-nums">
              {context.organization.currency} {trialBalance.totalDebit}
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {t("totalCredit")}: {context.organization.currency}{" "}
              {trialBalance.totalCredit}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("trialBalanceStatus")}
            </CardTitle>
            <Scale className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Badge
                variant={trialBalance.isBalanced ? "success" : "muted"}
              >
                <CheckCircle2 className="mr-1 h-3 w-3" />
                {trialBalance.isBalanced ? t("balanced") : t("unbalanced")}
              </Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {tCommon("difference")}: {trialBalance.difference}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>{t("quickActions")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {canWrite && (
            <Link
              href="/accounting/journal-entries"
              className="rounded-lg bg-[#0f2744] px-4 py-2 text-sm font-medium text-white hover:bg-[#16365e]"
            >
              {t("newJournalEntry")}
            </Link>
          )}
          <Link
            href="/accounting/accounts"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("manageAccounts")}
          </Link>
          <Link
            href="/accounting/general-ledger"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("viewGeneralLedger")}
          </Link>
          <Link
            href="/accounting/trial-balance"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("viewTrialBalance")}
          </Link>
        </CardContent>
      </Card>

      {/* Recent Posted Journal Entries */}
      <Card>
        <CardHeader>
          <CardTitle>{t("recentPostedTitle")}</CardTitle>
        </CardHeader>
        <CardContent>
          {recentPosted.length === 0 ? (
            <p className="text-sm text-slate-500">{t("recentPostedEmpty")}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4">{tCommon("date")}</th>
                    <th className="py-2 pr-4">Entry #</th>
                    <th className="py-2 pr-4">{tCommon("description")}</th>
                    <th className="py-2 pr-4 text-right">{tCommon("debit")}</th>
                    <th className="py-2 text-right">{tCommon("status")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {recentPosted.map((entry) => (
                    <tr key={entry.id}>
                      <td className="py-3 pr-4 whitespace-nowrap text-slate-600">
                        {dateFormatter.format(new Date(entry.entryDate))}
                      </td>
                      <td className="py-3 pr-4 font-medium text-[#0f2744]">
                        {entry.entryNumber}
                      </td>
                      <td className="py-3 pr-4 text-slate-700">
                        {entry.description}
                      </td>
                      <td className="py-3 pr-4 text-right font-medium tabular-nums">
                        {context.organization.currency} {entry.totalDebit}
                      </td>
                      <td className="py-3 text-right">
                        <Badge variant="success">
                          {tStatuses(entry.status)}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
