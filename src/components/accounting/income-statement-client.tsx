"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  ReportPrintHeader,
  ReportToolbar,
} from "@/components/accounting/report-toolbar";

export interface IncomeStatementAccountLine {
  accountId: string;
  accountCode: string;
  accountName: string;
  amount: string;
}

export interface IncomeStatementPeriodData {
  startDate: string;
  endDate: string;
  revenueAccounts: IncomeStatementAccountLine[];
  salesReturnsAccounts: IncomeStatementAccountLine[];
  cogsAccounts: IncomeStatementAccountLine[];
  operatingExpenseAccounts: IncomeStatementAccountLine[];
  otherIncomeAndExpenseAccounts: IncomeStatementAccountLine[];
  grossRevenue: string;
  salesReturnsAndAllowances: string;
  netRevenue: string;
  costOfGoodsSold: string;
  grossProfit: string;
  operatingExpenses: string;
  operatingProfit: string;
  otherIncomeAndExpenses: string;
  netProfitLoss: string;
}

export interface ComparisonMetricData {
  current: string;
  previous: string;
  absoluteDifference: string;
  percentageChange: string | null;
}

export interface IncomeStatementData {
  organizationId: string;
  currency: string;
  current: IncomeStatementPeriodData;
  previous: IncomeStatementPeriodData | null;
  comparison: {
    netRevenue: ComparisonMetricData;
    grossProfit: ComparisonMetricData;
    operatingProfit: ComparisonMetricData;
    netProfitLoss: ComparisonMetricData;
  } | null;
}

interface IncomeStatementClientProps {
  organizationId: string;
  organizationName: string;
  initialReport: IncomeStatementData;
}

function amountToneClass(value: string) {
  if (value.startsWith("-")) return "text-red-700";
  return "text-slate-900";
}

export function IncomeStatementClient({
  organizationId,
  organizationName,
  initialReport,
}: IncomeStatementClientProps) {
  const t = useTranslations("accounting.incomeStatement");
  const tExports = useTranslations("accounting.exports");
  const tComp = useTranslations("accounting.comparison");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [report, setReport] = useState<IncomeStatementData>(initialReport);
  const [startDate, setStartDate] = useState(
    initialReport.current.startDate.slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    initialReport.current.endDate.slice(0, 10)
  );
  const [comparePrevious, setComparePrevious] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        startDate,
        endDate,
        comparePrevious: String(comparePrevious),
      });
      const res = await fetch(
        `/api/organizations/${organizationId}/reports/income-statement?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setReport(data.incomeStatement);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  const exportPayload = useMemo(() => {
    const c = report.current;
    const p = report.previous;
    const headers = p
      ? ["Line Item", `${t("currentPeriod")} (${report.currency})`, `${t("previousPeriod")} (${report.currency})`]
      : ["Line Item", `Amount (${report.currency})`];

    const rows: Array<Array<string | number>> = [
      [t("grossRevenue"), c.grossRevenue, ...(p ? [p.grossRevenue] : [])],
      [t("salesReturns"), c.salesReturnsAndAllowances, ...(p ? [p.salesReturnsAndAllowances] : [])],
      [t("netRevenue"), c.netRevenue, ...(p ? [p.netRevenue] : [])],
      [t("cogs"), c.costOfGoodsSold, ...(p ? [p.costOfGoodsSold] : [])],
      [t("grossProfit"), c.grossProfit, ...(p ? [p.grossProfit] : [])],
      [t("operatingExpenses"), c.operatingExpenses, ...(p ? [p.operatingExpenses] : [])],
      [t("operatingProfit"), c.operatingProfit, ...(p ? [p.operatingProfit] : [])],
      [t("otherIncomeAndExpenses"), c.otherIncomeAndExpenses, ...(p ? [p.otherIncomeAndExpenses] : [])],
      [t("netProfitLoss"), c.netProfitLoss, ...(p ? [p.netProfitLoss] : [])],
    ];

    return {
      metadata: {
        organizationName,
        reportTitle: t("title"),
        periodLabel: `${tExports("periodLabel")}: ${startDate} – ${endDate}`,
        currency: report.currency,
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      headers,
      rows,
    };
  }, [report, organizationName, startDate, endDate, t, tExports]);

  const c = report.current;
  const p = report.previous;

  const summaryRows = [
    { label: t("grossRevenue"), curr: c.grossRevenue, prev: p?.grossRevenue, bold: false },
    { label: t("salesReturns"), curr: c.salesReturnsAndAllowances, prev: p?.salesReturnsAndAllowances, bold: false },
    { label: t("netRevenue"), curr: c.netRevenue, prev: p?.netRevenue, bold: true },
    { label: t("cogs"), curr: c.costOfGoodsSold, prev: p?.costOfGoodsSold, bold: false },
    { label: t("grossProfit"), curr: c.grossProfit, prev: p?.grossProfit, bold: true },
    { label: t("operatingExpenses"), curr: c.operatingExpenses, prev: p?.operatingExpenses, bold: false },
    { label: t("operatingProfit"), curr: c.operatingProfit, prev: p?.operatingProfit, bold: true },
    { label: t("otherIncomeAndExpenses"), curr: c.otherIncomeAndExpenses, prev: p?.otherIncomeAndExpenses, bold: false },
    { label: t("netProfitLoss"), curr: c.netProfitLoss, prev: p?.netProfitLoss, bold: true, grand: true },
  ];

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
          filenameBase={`income-statement-${startDate}-${endDate}`}
          metadata={exportPayload.metadata}
          headers={exportPayload.headers}
          rows={exportPayload.rows}
        />
      </div>

      <Card className="print:hidden">
        <CardContent className="p-4">
          <form
            onSubmit={handleGenerate}
            className="flex flex-wrap items-end gap-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="is-start">{t("startDate")}</Label>
              <Input
                id="is-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="is-end">{t("endDate")}</Label>
              <Input
                id="is-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
            <label className="flex items-center gap-2 pb-2 text-sm text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={comparePrevious}
                onChange={(e) => setComparePrevious(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              {t("comparePrevious")}
            </label>
            <Button type="submit" disabled={loading}>
              {t("generate")}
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
        <Skeleton className="h-80 w-full" />
      ) : (
        <div className="space-y-6">
          <Card>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-6 py-3">{tComp("metric")}</th>
                      <th className="px-6 py-3 text-right">
                        {t("currentPeriod")} ({report.currency})
                      </th>
                      {p && (
                        <th className="px-6 py-3 text-right">
                          {t("previousPeriod")} ({report.currency})
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {summaryRows.map((row) => (
                      <tr
                        key={row.label}
                        className={
                          row.grand
                            ? "border-t-2 border-slate-300 bg-slate-50 font-bold text-[#0f2744]"
                            : row.bold
                            ? "bg-slate-50/50 font-semibold text-slate-900"
                            : "text-slate-700"
                        }
                      >
                        <td className="px-6 py-3">{row.label}</td>
                        <td
                          className={`px-6 py-3 text-right tabular-nums ${amountToneClass(
                            row.curr
                          )}`}
                        >
                          {formatLocaleAmount(row.curr, locale)}
                        </td>
                        {p && (
                          <td className="px-6 py-3 text-right tabular-nums text-slate-600">
                            {formatLocaleAmount(row.prev ?? "0.00", locale)}
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {report.comparison && (
            <Card>
              <CardHeader>
                <CardTitle>{t("summaryComparison")}</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                      <tr>
                        <th className="px-6 py-2.5">{tComp("metric")}</th>
                        <th className="px-6 py-2.5 text-right">{t("change")}</th>
                        <th className="px-6 py-2.5 text-right">{t("pctChange")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[
                        { label: t("netRevenue"), m: report.comparison.netRevenue },
                        { label: t("grossProfit"), m: report.comparison.grossProfit },
                        { label: t("operatingProfit"), m: report.comparison.operatingProfit },
                        { label: t("netProfitLoss"), m: report.comparison.netProfitLoss },
                      ].map((item) => (
                        <tr key={item.label}>
                          <td className="px-6 py-2.5 font-medium">{item.label}</td>
                          <td
                            className={`px-6 py-2.5 text-right tabular-nums ${amountToneClass(
                              item.m.absoluteDifference
                            )}`}
                          >
                            {formatLocaleAmount(item.m.absoluteDifference, locale)}
                          </td>
                          <td className="px-6 py-2.5 text-right tabular-nums">
                            {item.m.percentageChange !== null
                              ? `${item.m.percentageChange}%`
                              : tComp("notApplicable")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}
    </div>
  );
}
