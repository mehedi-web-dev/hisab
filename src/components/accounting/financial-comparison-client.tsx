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
import type { ComparisonMetricData } from "@/components/accounting/income-statement-client";

export interface FinancialComparisonData {
  organizationId: string;
  currency: string;
  currentPeriod: { startDate: string; endDate: string };
  previousPeriod: { startDate: string; endDate: string };
  incomeStatementComparison: {
    netRevenue: ComparisonMetricData;
    costOfGoodsSold: ComparisonMetricData;
    grossProfit: ComparisonMetricData;
    operatingExpenses: ComparisonMetricData;
    operatingProfit: ComparisonMetricData;
    netProfitLoss: ComparisonMetricData;
  };
  balanceSheetComparison: {
    currentAsOfDate: string;
    previousAsOfDate: string;
    totalAssets: ComparisonMetricData;
    totalLiabilities: ComparisonMetricData;
    totalEquity: ComparisonMetricData;
  };
}

interface FinancialComparisonClientProps {
  organizationId: string;
  organizationName: string;
  initialReport: FinancialComparisonData;
}

export function FinancialComparisonClient({
  organizationId,
  organizationName,
  initialReport,
}: FinancialComparisonClientProps) {
  const t = useTranslations("accounting.comparison");
  const tIs = useTranslations("accounting.incomeStatement");
  const tBs = useTranslations("accounting.balanceSheet");
  const tExports = useTranslations("accounting.exports");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [report, setReport] = useState<FinancialComparisonData>(initialReport);
  const [startDate, setStartDate] = useState(
    initialReport.currentPeriod.startDate.slice(0, 10)
  );
  const [endDate, setEndDate] = useState(
    initialReport.currentPeriod.endDate.slice(0, 10)
  );
  const [compareStartDate, setCompareStartDate] = useState("");
  const [compareEndDate, setCompareEndDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleGenerate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ startDate, endDate });
      if (compareStartDate) params.set("compareStartDate", compareStartDate);
      if (compareEndDate) params.set("compareEndDate", compareEndDate);

      const res = await fetch(
        `/api/organizations/${organizationId}/reports/financial-comparison?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setReport(data.comparison);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  const incomeRows = useMemo(
    () => [
      { label: tIs("netRevenue"), m: report.incomeStatementComparison.netRevenue },
      { label: tIs("cogs"), m: report.incomeStatementComparison.costOfGoodsSold },
      { label: tIs("grossProfit"), m: report.incomeStatementComparison.grossProfit },
      { label: tIs("operatingExpenses"), m: report.incomeStatementComparison.operatingExpenses },
      { label: tIs("operatingProfit"), m: report.incomeStatementComparison.operatingProfit },
      { label: tIs("netProfitLoss"), m: report.incomeStatementComparison.netProfitLoss },
    ],
    [report, tIs]
  );

  const balanceRows = useMemo(
    () => [
      { label: tBs("totalAssets"), m: report.balanceSheetComparison.totalAssets },
      { label: tBs("totalLiabilities"), m: report.balanceSheetComparison.totalLiabilities },
      { label: tBs("totalEquity"), m: report.balanceSheetComparison.totalEquity },
    ],
    [report, tBs]
  );

  const exportPayload = useMemo(() => {
    const all = [...incomeRows, ...balanceRows];
    return {
      metadata: {
        organizationName,
        reportTitle: t("title"),
        periodLabel: `${tExports("periodLabel")}: ${startDate} – ${endDate}`,
        currency: report.currency,
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      headers: [
        t("metric"),
        `${t("currentValue")} (${report.currency})`,
        `${t("previousValue")} (${report.currency})`,
        t("difference"),
        t("percentageChange"),
      ],
      rows: all.map((r) => [
        r.label,
        r.m.current,
        r.m.previous,
        r.m.absoluteDifference,
        r.m.percentageChange !== null ? `${r.m.percentageChange}%` : t("notApplicable"),
      ]),
    };
  }, [incomeRows, balanceRows, organizationName, startDate, endDate, report.currency, t, tExports]);

  function renderComparisonTable(
    title: string,
    rows: Array<{ label: string; m: ComparisonMetricData }>
  ) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>{title}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-6 py-3">{t("metric")}</th>
                  <th className="px-6 py-3 text-right">
                    {t("currentValue")} ({report.currency})
                  </th>
                  <th className="px-6 py-3 text-right">
                    {t("previousValue")} ({report.currency})
                  </th>
                  <th className="px-6 py-3 text-right">{t("difference")}</th>
                  <th className="px-6 py-3 text-right">
                    {t("percentageChange")}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => {
                  const isNegDiff = row.m.absoluteDifference.startsWith("-");
                  return (
                    <tr key={row.label}>
                      <td className="px-6 py-3 font-medium text-slate-900">
                        {row.label}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums">
                        {formatLocaleAmount(row.m.current, locale)}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums text-slate-600">
                        {formatLocaleAmount(row.m.previous, locale)}
                      </td>
                      <td
                        className={`px-6 py-3 text-right tabular-nums ${
                          isNegDiff ? "text-red-700" : "text-emerald-700"
                        }`}
                      >
                        {formatLocaleAmount(row.m.absoluteDifference, locale)}
                      </td>
                      <td className="px-6 py-3 text-right tabular-nums text-slate-700">
                        {row.m.percentageChange !== null
                          ? `${row.m.percentageChange}%`
                          : t("notApplicable")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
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
          filenameBase={`financial-comparison-${startDate}-${endDate}`}
          metadata={exportPayload.metadata}
          headers={exportPayload.headers}
          rows={exportPayload.rows}
        />
      </div>

      <Card className="print:hidden">
        <CardContent className="p-4">
          <form
            onSubmit={handleGenerate}
            className="grid gap-4 sm:grid-cols-5 sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="fc-start">{t("startDate")}</Label>
              <Input
                id="fc-start"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fc-end">{t("endDate")}</Label>
              <Input
                id="fc-end"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fc-cstart">{t("compareStartDate")}</Label>
              <Input
                id="fc-cstart"
                type="date"
                value={compareStartDate}
                onChange={(e) => setCompareStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="fc-cend">{t("compareEndDate")}</Label>
              <Input
                id="fc-cend"
                type="date"
                value={compareEndDate}
                onChange={(e) => setCompareEndDate(e.target.value)}
              />
            </div>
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
          {renderComparisonTable(t("incomeSection"), incomeRows)}
          {renderComparisonTable(t("balanceSection"), balanceRows)}
        </div>
      )}
    </div>
  );
}
