"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export interface TrialBalanceData {
  organizationId: string;
  asOfDate: string;
  rows: Array<{
    accountId: string;
    accountCode: string;
    accountName: string;
    accountType: string;
    debitBalance: string;
    creditBalance: string;
  }>;
  totalDebit: string;
  totalCredit: string;
  difference: string;
  isBalanced: boolean;
}

interface TrialBalanceClientProps {
  organizationId: string;
  organizationName: string;
  currency: string;
  initialReport: TrialBalanceData;
}

export function TrialBalanceClient({
  organizationId,
  organizationName,
  currency,
  initialReport,
}: TrialBalanceClientProps) {
  const t = useTranslations("accounting.trialBalance");
  const tTypes = useTranslations("accounting.accountTypes");
  const tCommon = useTranslations("accounting.common");
  const tRootCommon = useTranslations("common");

  const [report, setReport] = useState<TrialBalanceData>(initialReport);
  const [asOfDate, setAsOfDate] = useState(
    initialReport.asOfDate.slice(0, 10)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/organizations/${organizationId}/reports/trial-balance?asOfDate=${encodeURIComponent(
          asOfDate
        )}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setReport(data.trialBalance);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {t("subtitle", { org: organizationName })}
          </p>
        </div>

        <Badge variant={report.isBalanced ? "success" : "muted"}>
          {report.isBalanced ? (
            <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
          ) : (
            <AlertTriangle className="mr-1 h-3.5 w-3.5" />
          )}
          {report.isBalanced ? t("balancedStatus") : t("unbalancedStatus")}
        </Badge>
      </div>

      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleGenerate}
            className="flex flex-col gap-4 sm:flex-row sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="tb-as-of">{t("asOfDate")}</Label>
              <Input
                id="tb-as-of"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={loading}>
              {t("refresh")}
            </Button>
          </form>
        </CardContent>
      </Card>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card>
          <CardContent className="p-0">
            {report.rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {t("empty")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">{t("accountCode")}</th>
                      <th className="px-4 py-3">{t("accountName")}</th>
                      <th className="px-4 py-3">{t("accountType")}</th>
                      <th className="px-4 py-3 text-right">
                        {t("debitBalance")}
                      </th>
                      <th className="px-4 py-3 text-right">
                        {t("creditBalance")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.rows.map((row) => (
                      <tr key={row.accountId} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                          {row.accountCode}
                        </td>
                        <td className="px-4 py-3 font-medium text-slate-900">
                          {row.accountName}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">
                            {tTypes(
                              row.accountType as
                                | "ASSET"
                                | "LIABILITY"
                                | "EQUITY"
                                | "REVENUE"
                                | "EXPENSE"
                            )}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.debitBalance}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {row.creditBalance}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-slate-300 bg-slate-50 font-semibold text-slate-900">
                    <tr>
                      <td colSpan={3} className="px-4 py-3">
                        {t("totals")} ({currency}) · {tCommon("difference")}:{" "}
                        {report.difference}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {report.totalDebit}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {report.totalCredit}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
