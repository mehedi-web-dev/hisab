"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ReportPrintHeader,
  ReportToolbar,
} from "@/components/accounting/report-toolbar";

export interface CashFlowLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: string;
}

export interface CashFlowData {
  organizationId: string;
  currency: string;
  startDate: string;
  endDate: string;
  operatingActivities: {
    netProfitLoss: string;
    nonCashAdjustments: CashFlowLine[];
    totalNonCashAdjustments: string;
    workingCapitalChanges: CashFlowLine[];
    totalWorkingCapitalChanges: string;
    netCashFromOperating: string;
  };
  investingActivities: {
    items: CashFlowLine[];
    netCashFromInvesting: string;
  };
  financingActivities: {
    items: CashFlowLine[];
    netCashFromFinancing: string;
  };
  netChangeInCash: string;
  openingCashBalance: string;
  closingCashBalance: string;
  actualClosingCashBalance: string;
  reconciliationDifference: string;
  isReconciled: boolean;
}

interface CashFlowClientProps {
  organizationId: string;
  organizationName: string;
  initialReport: CashFlowData;
}

export function CashFlowClient({
  organizationId,
  organizationName,
  initialReport,
}: CashFlowClientProps) {
  const t = useTranslations("accounting.cashFlow");
  const tExports = useTranslations("accounting.exports");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [report, setReport] = useState<CashFlowData>(initialReport);
  const [startDate, setStartDate] = useState(
    initialReport.startDate.slice(0, 10)
  );
  const [endDate, setEndDate] = useState(initialReport.endDate.slice(0, 10));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      const res = await fetch(
        `/api/organizations/${organizationId}/reports/cash-flow?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setReport(data.cashFlow);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  const exportPayload = useMemo(() => {
    const op = report.operatingActivities;
    const rows: Array<Array<string | number>> = [
      [t("operatingActivities"), t("netProfitLoss"), op.netProfitLoss],
      ...op.nonCashAdjustments.map((item) => [
        t("nonCashAdjustments"),
        `${item.accountCode} - ${item.accountName}`,
        item.amount,
      ]),
      [t("nonCashAdjustments"), t("totalNonCashAdjustments"), op.totalNonCashAdjustments],
      ...op.workingCapitalChanges.map((item) => [
        t("workingCapitalChanges"),
        `${item.accountCode} - ${item.accountName}`,
        item.amount,
      ]),
      [t("workingCapitalChanges"), t("totalWorkingCapitalChanges"), op.totalWorkingCapitalChanges],
      [t("operatingActivities"), t("netCashFromOperating"), op.netCashFromOperating],
      ...report.investingActivities.items.map((item) => [
        t("investingActivities"),
        `${item.accountCode} - ${item.accountName}`,
        item.amount,
      ]),
      [t("investingActivities"), t("netCashFromInvesting"), report.investingActivities.netCashFromInvesting],
      ...report.financingActivities.items.map((item) => [
        t("financingActivities"),
        `${item.accountCode} - ${item.accountName}`,
        item.amount,
      ]),
      [t("financingActivities"), t("netCashFromFinancing"), report.financingActivities.netCashFromFinancing],
      ["Summary", t("netChangeInCash"), report.netChangeInCash],
      ["Summary", t("openingCashBalance"), report.openingCashBalance],
      ["Summary", t("closingCashBalance"), report.closingCashBalance],
      ["Summary", t("actualClosingCashBalance"), report.actualClosingCashBalance],
      ["Summary", t("reconciliationDifference"), report.reconciliationDifference],
    ];

    return {
      metadata: {
        organizationName,
        reportTitle: t("title"),
        periodLabel: `${tExports("periodLabel")}: ${startDate} – ${endDate}`,
        currency: report.currency,
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      headers: ["Section", "Item", `Amount (${report.currency})`],
      rows,
    };
  }, [report, organizationName, startDate, endDate, t, tExports]);

  function renderFlowAmount(amount: string) {
    const isOutflow = amount.startsWith("-");
    return (
      <span className="inline-flex items-center gap-2 tabular-nums">
        <span className={isOutflow ? "text-red-700" : "text-emerald-700"}>
          {formatLocaleAmount(amount, locale)}
        </span>
        {amount !== "0.00" && (
          <Badge variant={isOutflow ? "muted" : "success"}>
            {isOutflow ? t("outflow") : t("inflow")}
          </Badge>
        )}
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <ReportPrintHeader metadata={exportPayload.metadata} />

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {t("subtitle", { org: organizationName })}
          </p>
        </div>

        <ReportToolbar
          filenameBase={`cash-flow-${startDate}-${endDate}`}
          metadata={exportPayload.metadata}
          headers={exportPayload.headers}
          rows={exportPayload.rows}
        />
      </div>

      <Card className="print:hidden">
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-end">
          <form onSubmit={handleGenerate} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="cf-start">{t("startDate")}</Label>
              <Input
                id="cf-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="cf-end">{t("endDate")}</Label>
              <Input
                id="cf-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={loading}>
              {t("generate")}
            </Button>
          </form>

          <Badge variant={report.isReconciled ? "success" : "muted"}>
            {report.isReconciled ? (
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="mr-1 h-3.5 w-3.5" />
            )}
            {report.isReconciled ? t("reconciled") : t("unreconciled")}
          </Badge>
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
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="space-y-6">
          {/* Operating Activities */}
          <Card>
            <CardHeader>
              <CardTitle>{t("operatingActivities")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between font-medium">
                <span>{t("netProfitLoss")}</span>
                {renderFlowAmount(report.operatingActivities.netProfitLoss)}
              </div>

              {report.operatingActivities.nonCashAdjustments.length > 0 && (
                <div className="border-t border-slate-100 pt-2 space-y-1.5">
                  <p className="text-xs font-semibold uppercase text-slate-400">
                    {t("nonCashAdjustments")}
                  </p>
                  {report.operatingActivities.nonCashAdjustments.map((item) => (
                    <div
                      key={item.accountId}
                      className="flex items-center justify-between text-slate-600"
                    >
                      <span>
                        {item.accountCode} — {item.accountName}
                      </span>
                      {renderFlowAmount(item.amount)}
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-slate-100 pt-2 space-y-1.5">
                <p className="text-xs font-semibold uppercase text-slate-400">
                  {t("workingCapitalChanges")}
                </p>
                {report.operatingActivities.workingCapitalChanges.length ===
                0 ? (
                  <p className="text-xs text-slate-400">{t("noItems")}</p>
                ) : (
                  report.operatingActivities.workingCapitalChanges.map(
                    (item) => (
                      <div
                        key={item.accountId}
                        className="flex items-center justify-between text-slate-600"
                      >
                        <span>
                          {item.accountCode} — {item.accountName}
                        </span>
                        {renderFlowAmount(item.amount)}
                      </div>
                    )
                  )
                )}
              </div>

              <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-semibold text-[#0f2744]">
                <span>{t("netCashFromOperating")}</span>
                {renderFlowAmount(
                  report.operatingActivities.netCashFromOperating
                )}
              </div>
            </CardContent>
          </Card>

          {/* Investing & Financing */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>{t("investingActivities")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.investingActivities.items.length === 0 ? (
                  <p className="text-xs text-slate-400">{t("noItems")}</p>
                ) : (
                  report.investingActivities.items.map((item) => (
                    <div
                      key={item.accountId}
                      className="flex items-center justify-between text-slate-600"
                    >
                      <span>
                        {item.accountCode} — {item.accountName}
                      </span>
                      {renderFlowAmount(item.amount)}
                    </div>
                  ))
                )}
                <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-semibold text-[#0f2744]">
                  <span>{t("netCashFromInvesting")}</span>
                  {renderFlowAmount(
                    report.investingActivities.netCashFromInvesting
                  )}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("financingActivities")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                {report.financingActivities.items.length === 0 ? (
                  <p className="text-xs text-slate-400">{t("noItems")}</p>
                ) : (
                  report.financingActivities.items.map((item) => (
                    <div
                      key={item.accountId}
                      className="flex items-center justify-between text-slate-600"
                    >
                      <span>
                        {item.accountCode} — {item.accountName}
                      </span>
                      {renderFlowAmount(item.amount)}
                    </div>
                  ))
                )}
                <div className="flex items-center justify-between border-t border-slate-200 pt-3 font-semibold text-[#0f2744]">
                  <span>{t("netCashFromFinancing")}</span>
                  {renderFlowAmount(
                    report.financingActivities.netCashFromFinancing
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Cash Reconciliation Summary */}
          <Card>
            <CardContent className="divide-y divide-slate-100 p-6 text-sm">
              <div className="flex items-center justify-between py-2">
                <span>{t("netChangeInCash")}</span>
                <span className="font-semibold tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.netChangeInCash, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2">
                <span>{t("openingCashBalance")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.openingCashBalance, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 font-bold text-[#0f2744]">
                <span>{t("closingCashBalance")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.closingCashBalance, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between py-2 text-slate-600">
                <span>{t("actualClosingCashBalance")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.actualClosingCashBalance, locale)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 text-xs text-slate-500">
                <span>{t("reconciliationDifference")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.reconciliationDifference, locale)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
