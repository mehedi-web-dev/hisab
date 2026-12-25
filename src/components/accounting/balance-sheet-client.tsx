"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from "lucide-react";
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

export interface BalanceSheetAccountLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  category: string;
  subcategory: string | null;
  amount: string;
}

export interface BalanceSheetData {
  organizationId: string;
  currency: string;
  asOfDate: string;
  assets: {
    currentAssets: BalanceSheetAccountLine[];
    nonCurrentAssets: BalanceSheetAccountLine[];
    totalCurrentAssets: string;
    totalNonCurrentAssets: string;
    totalAssets: string;
  };
  liabilities: {
    currentLiabilities: BalanceSheetAccountLine[];
    nonCurrentLiabilities: BalanceSheetAccountLine[];
    totalCurrentLiabilities: string;
    totalNonCurrentLiabilities: string;
    totalLiabilities: string;
  };
  equity: {
    ownersEquity: BalanceSheetAccountLine[];
    retainedEarnings: string;
    currentPeriodNetProfitLoss: string;
    totalEquity: string;
  };
  totalLiabilitiesAndEquity: string;
  difference: string;
  isBalanced: boolean;
}

interface BalanceSheetClientProps {
  organizationId: string;
  organizationName: string;
  initialReport: BalanceSheetData;
}

export function BalanceSheetClient({
  organizationId,
  organizationName,
  initialReport,
}: BalanceSheetClientProps) {
  const t = useTranslations("accounting.balanceSheet");
  const tExports = useTranslations("accounting.exports");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [report, setReport] = useState<BalanceSheetData>(initialReport);
  const [asOfDate, setAsOfDate] = useState(
    initialReport.asOfDate.slice(0, 10)
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    currentAssets: true,
    nonCurrentAssets: true,
    currentLiabilities: true,
    nonCurrentLiabilities: true,
    ownersEquity: true,
  });

  function toggleSection(key: string) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/organizations/${organizationId}/reports/balance-sheet?asOfDate=${encodeURIComponent(
          asOfDate
        )}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setReport(data.balanceSheet);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  const exportPayload = useMemo(() => {
    const rows: Array<Array<string | number>> = [
      ["ASSETS", "", ""],
      ...report.assets.currentAssets.map((a) => [
        t("currentAssets"),
        `${a.accountCode} - ${a.accountName}`,
        a.amount,
      ]),
      [t("totalCurrentAssets"), "", report.assets.totalCurrentAssets],
      ...report.assets.nonCurrentAssets.map((a) => [
        t("nonCurrentAssets"),
        `${a.accountCode} - ${a.accountName}`,
        a.amount,
      ]),
      [t("totalNonCurrentAssets"), "", report.assets.totalNonCurrentAssets],
      [t("totalAssets"), "", report.assets.totalAssets],
      ["", "", ""],
      ["LIABILITIES", "", ""],
      ...report.liabilities.currentLiabilities.map((a) => [
        t("currentLiabilities"),
        `${a.accountCode} - ${a.accountName}`,
        a.amount,
      ]),
      [t("totalCurrentLiabilities"), "", report.liabilities.totalCurrentLiabilities],
      ...report.liabilities.nonCurrentLiabilities.map((a) => [
        t("nonCurrentLiabilities"),
        `${a.accountCode} - ${a.accountName}`,
        a.amount,
      ]),
      [t("totalNonCurrentLiabilities"), "", report.liabilities.totalNonCurrentLiabilities],
      [t("totalLiabilities"), "", report.liabilities.totalLiabilities],
      ["", "", ""],
      ["EQUITY", "", ""],
      ...report.equity.ownersEquity.map((a) => [
        t("ownersEquity"),
        `${a.accountCode} - ${a.accountName}`,
        a.amount,
      ]),
      [t("retainedEarnings"), "", report.equity.retainedEarnings],
      [t("currentPeriodNetProfitLoss"), "", report.equity.currentPeriodNetProfitLoss],
      [t("totalEquity"), "", report.equity.totalEquity],
      [t("totalLiabilitiesAndEquity"), "", report.totalLiabilitiesAndEquity],
    ];

    return {
      metadata: {
        organizationName,
        reportTitle: t("title"),
        periodLabel: `${tExports("asOfLabel")}: ${asOfDate}`,
        currency: report.currency,
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      headers: ["Section", "Account", `Amount (${report.currency})`],
      rows,
    };
  }, [report, organizationName, asOfDate, t, tExports]);

  function renderAccountGroup(
    key: string,
    title: string,
    items: BalanceSheetAccountLine[],
    subtotalLabel: string,
    subtotalValue: string
  ) {
    const isOpen = expanded[key] ?? true;
    return (
      <div className="border-b border-slate-100 last:border-b-0">
        <button
          type="button"
          onClick={() => toggleSection(key)}
          className="flex w-full items-center justify-between py-2.5 text-left text-sm font-semibold text-slate-800 hover:text-[#0f2744] cursor-pointer"
        >
          <span className="flex items-center gap-1.5">
            {isOpen ? (
              <ChevronDown className="h-4 w-4 print:hidden" />
            ) : (
              <ChevronRight className="h-4 w-4 print:hidden" />
            )}
            {title}
          </span>
          <span className="tabular-nums">
            {formatLocaleAmount(subtotalValue, locale)}
          </span>
        </button>

        {isOpen && (
          <div className="pb-3 pl-5 space-y-1.5">
            {items.length === 0 ? (
              <p className="text-xs text-slate-400">{t("emptyCategory")}</p>
            ) : (
              items.map((item) => (
                <div
                  key={item.accountId}
                  className="flex items-center justify-between text-sm text-slate-600"
                >
                  <span>
                    <span className="font-mono text-xs text-slate-400 mr-2">
                      {item.accountCode}
                    </span>
                    {item.accountName}
                  </span>
                  <span className="tabular-nums">
                    {formatLocaleAmount(item.amount, locale)}
                  </span>
                </div>
              ))
            )}
            <div className="flex items-center justify-between border-t border-slate-100 pt-1.5 text-xs font-semibold text-slate-700">
              <span>{subtotalLabel}</span>
              <span className="tabular-nums">
                {formatLocaleAmount(subtotalValue, locale)}
              </span>
            </div>
          </div>
        )}
      </div>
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
          filenameBase={`balance-sheet-${asOfDate}`}
          metadata={exportPayload.metadata}
          headers={exportPayload.headers}
          rows={exportPayload.rows}
        />
      </div>

      {/* Filters & Equation Status */}
      <Card className="print:hidden">
        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-end">
          <form onSubmit={handleGenerate} className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="bs-as-of">{t("asOfDate")}</Label>
              <Input
                id="bs-as-of"
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                required
              />
            </div>
            <Button type="submit" disabled={loading}>
              {t("generate")}
            </Button>
          </form>

          <Badge variant={report.isBalanced ? "success" : "muted"}>
            {report.isBalanced ? (
              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="mr-1 h-3.5 w-3.5" />
            )}
            {report.isBalanced ? t("balanced") : t("unbalanced")}
          </Badge>
        </CardContent>
      </Card>

      {!report.isBalanced && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
        >
          <strong>{t("unbalanced")}</strong> — {t("equationDifference")}:{" "}
          {report.currency} {formatLocaleAmount(report.difference, locale)}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <div className="grid gap-6 lg:grid-cols-2">
          {/* Assets Card */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="text-[#0f2744]">
                {t("assets")} ({report.currency})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              {renderAccountGroup(
                "currentAssets",
                t("currentAssets"),
                report.assets.currentAssets,
                t("totalCurrentAssets"),
                report.assets.totalCurrentAssets
              )}
              {renderAccountGroup(
                "nonCurrentAssets",
                t("nonCurrentAssets"),
                report.assets.nonCurrentAssets,
                t("totalNonCurrentAssets"),
                report.assets.totalNonCurrentAssets
              )}

              <div className="mt-4 flex items-center justify-between border-t-2 border-slate-300 pt-3 text-base font-bold text-[#0f2744]">
                <span>{t("totalAssets")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.assets.totalAssets, locale)}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Liabilities & Equity Card */}
          <Card>
            <CardHeader className="border-b border-slate-100 pb-3">
              <CardTitle className="text-[#0f2744]">
                {t("liabilities")} & {t("equity")} ({report.currency})
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4 space-y-4">
              <div>
                {renderAccountGroup(
                  "currentLiabilities",
                  t("currentLiabilities"),
                  report.liabilities.currentLiabilities,
                  t("totalCurrentLiabilities"),
                  report.liabilities.totalCurrentLiabilities
                )}
                {renderAccountGroup(
                  "nonCurrentLiabilities",
                  t("nonCurrentLiabilities"),
                  report.liabilities.nonCurrentLiabilities,
                  t("totalNonCurrentLiabilities"),
                  report.liabilities.totalNonCurrentLiabilities
                )}
                <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
                  <span>{t("totalLiabilities")}</span>
                  <span className="tabular-nums">
                    {formatLocaleAmount(
                      report.liabilities.totalLiabilities,
                      locale
                    )}
                  </span>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                {renderAccountGroup(
                  "ownersEquity",
                  t("ownersEquity"),
                  report.equity.ownersEquity,
                  t("ownersEquity"),
                  report.equity.ownersEquity.length > 0
                    ? report.equity.ownersEquity[0].amount
                    : "0.00"
                )}
                <div className="flex items-center justify-between py-1.5 text-sm text-slate-700">
                  <span>{t("retainedEarnings")}</span>
                  <span className="tabular-nums">
                    {formatLocaleAmount(report.equity.retainedEarnings, locale)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-1.5 text-sm text-slate-700">
                  <span>{t("currentPeriodNetProfitLoss")}</span>
                  <span className="tabular-nums">
                    {formatLocaleAmount(
                      report.equity.currentPeriodNetProfitLoss,
                      locale
                    )}
                  </span>
                </div>
                <div className="mt-2 flex items-center justify-between border-t border-slate-200 pt-2 text-sm font-semibold text-slate-900">
                  <span>{t("totalEquity")}</span>
                  <span className="tabular-nums">
                    {formatLocaleAmount(report.equity.totalEquity, locale)}
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between border-t-2 border-slate-300 pt-3 text-base font-bold text-[#0f2744]">
                <span>{t("totalLiabilitiesAndEquity")}</span>
                <span className="tabular-nums">
                  {report.currency}{" "}
                  {formatLocaleAmount(report.totalLiabilitiesAndEquity, locale)}
                </span>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
