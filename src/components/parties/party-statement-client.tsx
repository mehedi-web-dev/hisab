"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ArrowLeft, Download, Printer } from "lucide-react";
import { Link } from "@/i18n/navigation";
import {
  buildCsvContent,
  formatLocaleAmount,
  triggerFileDownload,
} from "@/lib/accounting/report-export";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import type { PartyType } from "./party-manager-client";

export interface PartyStatementData {
  organizationId: string;
  partyType: PartyType;
  partyId: string;
  partyCode: string;
  partyName: string;
  currency: string;
  fromDate: string | null;
  toDate: string | null;
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  transactions: Array<{
    entryId: string;
    entryNumber: string;
    entryDate: string;
    reference: string | null;
    description: string;
    debit: string;
    credit: string;
    runningBalance: string;
  }>;
}

interface PartyStatementClientProps {
  partyType: PartyType;
  organizationId: string;
  organizationName: string;
  partyDetails: {
    email: string | null;
    phone: string | null;
    companyName: string | null;
    billingAddress: string | null;
  };
  initialStatement: PartyStatementData;
}

export function PartyStatementClient({
  partyType,
  organizationId,
  organizationName,
  partyDetails,
  initialStatement,
}: PartyStatementClientProps) {
  const t = useTranslations("parties.statement");
  const tExports = useTranslations("accounting.exports");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const isCustomer = partyType === "CUSTOMER";
  const backPath = isCustomer ? "/contacts/customers" : "/contacts/vendors";
  const endpointUrl = isCustomer
    ? `/api/organizations/${organizationId}/customers/${initialStatement.partyId}/statement`
    : `/api/organizations/${organizationId}/vendors/${initialStatement.partyId}/statement`;

  const [statement, setStatement] =
    useState<PartyStatementData>(initialStatement);
  const [fromDate, setFromDate] = useState(
    initialStatement.fromDate?.slice(0, 10) ?? ""
  );
  const [toDate, setToDate] = useState(
    initialStatement.toDate?.slice(0, 10) ?? ""
  );
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  );

  async function handleFilter(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);

      const res = await fetch(`${endpointUrl}?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setStatement(data.statement);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  function handleExportCsv() {
    const periodText =
      fromDate || toDate
        ? `${fromDate || "..."} – ${toDate || "..."}`
        : "All Dates";
    const csv = buildCsvContent(
      {
        organizationName,
        reportTitle: `${isCustomer ? t("customerTitle") : t("vendorTitle")} — ${statement.partyCode} ${statement.partyName}`,
        periodLabel: periodText,
        currency: statement.currency,
        generatedAt: new Date().toISOString().slice(0, 10),
      },
      [
        t("date"),
        t("entryNumber"),
        t("reference"),
        t("description"),
        t("debit"),
        t("credit"),
        t("runningBalance"),
      ],
      statement.transactions.map((tx) => [
        tx.entryDate.slice(0, 10),
        tx.entryNumber,
        tx.reference ?? "",
        tx.description,
        tx.debit,
        tx.credit,
        tx.runningBalance,
      ])
    );

    triggerFileDownload(
      `${statement.partyCode.toLowerCase()}-statement.csv`,
      csv,
      "text/csv;charset=utf-8;"
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <Link
            href={backPath}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-[#0f2744]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isCustomer ? t("backToCustomers") : t("backToVendors")}
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0f2744]">
            {isCustomer ? t("customerTitle") : t("vendorTitle")}
          </h1>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            {tExports("printPdf")}
          </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            {tExports("exportCsv")}
          </Button>
        </div>
      </div>

      {/* Print Header */}
      <div className="hidden border-b border-slate-300 pb-4 print:block">
        <p className="text-xs font-semibold uppercase text-slate-500">
          {organizationName}
        </p>
        <h2 className="text-xl font-bold text-slate-900">
          {isCustomer ? t("customerTitle") : t("vendorTitle")} —{" "}
          {statement.partyCode} {statement.partyName}
        </h2>
        <p className="mt-1 text-xs text-slate-600">
          {tExports("currencyLabel")}: {statement.currency} ·{" "}
          {tExports("generatedOn")}: {new Date().toISOString().slice(0, 10)}
        </p>
      </div>

      {/* Party Summary Card */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>
              <span className="font-mono text-sm text-slate-500 mr-2">
                {statement.partyCode}
              </span>
              {statement.partyName}
            </span>
            <span className="text-sm font-normal text-slate-500">
              {statement.currency}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 text-sm sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <p className="text-xs text-slate-400">{partyDetails.companyName ?? organizationName}</p>
            <p className="text-xs text-slate-600">{partyDetails.email ?? "—"}</p>
            <p className="text-xs text-slate-600">{partyDetails.phone ?? "—"}</p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t("openingBalance")}</p>
            <p className="mt-1 font-semibold tabular-nums">
              {statement.currency}{" "}
              {formatLocaleAmount(statement.openingBalance, locale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t("totalDebit")}</p>
            <p className="mt-1 font-semibold tabular-nums">
              {statement.currency}{" "}
              {formatLocaleAmount(statement.totalDebit, locale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t("totalCredit")}</p>
            <p className="mt-1 font-semibold tabular-nums">
              {statement.currency}{" "}
              {formatLocaleAmount(statement.totalCredit, locale)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-400">{t("closingBalance")}</p>
            <p className="mt-1 text-base font-bold text-[#0f2744] tabular-nums">
              {statement.currency}{" "}
              {formatLocaleAmount(statement.closingBalance, locale)}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Date Filters */}
      <Card className="print:hidden">
        <CardContent className="p-4">
          <form
            onSubmit={handleFilter}
            className="flex flex-wrap items-end gap-4"
          >
            <div className="space-y-1.5">
              <Label htmlFor="stmt-from">{t("fromDate")}</Label>
              <Input
                id="stmt-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="stmt-to">{t("toDate")}</Label>
              <Input
                id="stmt-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={loading}>
              {t("applyFilters")}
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
            {statement.transactions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {t("noTransactions")}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-3">{t("date")}</th>
                      <th className="px-4 py-3">{t("entryNumber")}</th>
                      <th className="px-4 py-3">{t("reference")}</th>
                      <th className="px-4 py-3">{t("description")}</th>
                      <th className="px-4 py-3 text-right">{t("debit")}</th>
                      <th className="px-4 py-3 text-right">{t("credit")}</th>
                      <th className="px-4 py-3 text-right">
                        {t("runningBalance")}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {statement.transactions.map((tx, idx) => (
                      <tr key={`${tx.entryId}-${idx}`}>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {dateFormatter.format(new Date(tx.entryDate))}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                          {tx.entryNumber}
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500">
                          {tx.reference ?? "—"}
                        </td>
                        <td className="px-4 py-3 text-slate-700">
                          {tx.description}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatLocaleAmount(tx.debit, locale)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {formatLocaleAmount(tx.credit, locale)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                          {formatLocaleAmount(tx.runningBalance, locale)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
