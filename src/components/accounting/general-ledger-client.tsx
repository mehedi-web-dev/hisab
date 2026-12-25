"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export interface LedgerTransactionRow {
  entryId: string;
  entryNumber: string;
  entryDate: string;
  reference: string | null;
  description: string;
  debit: string;
  credit: string;
  runningBalance: string;
}

export interface AccountLedgerItem {
  accountId: string;
  accountCode: string;
  accountName: string;
  accountType: string;
  openingBalance: string;
  totalDebit: string;
  totalCredit: string;
  closingBalance: string;
  transactions: LedgerTransactionRow[];
}

export interface LedgerAccountOption {
  id: string;
  code: string;
  name: string;
}

interface GeneralLedgerClientProps {
  organizationId: string;
  organizationName: string;
  currency: string;
  accounts: LedgerAccountOption[];
  initialLedger: AccountLedgerItem[];
}

export function GeneralLedgerClient({
  organizationId,
  organizationName,
  currency,
  accounts,
  initialLedger,
}: GeneralLedgerClientProps) {
  const t = useTranslations("accounting.generalLedger");
  const tCommon = useTranslations("accounting.common");
  const tTypes = useTranslations("accounting.accountTypes");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [ledger, setLedger] = useState<AccountLedgerItem[]>(initialLedger);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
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
      if (selectedAccountId) params.set("accountId", selectedAccountId);
      if (fromDate) params.set("fromDate", fromDate);
      if (toDate) params.set("toDate", toDate);

      const res = await fetch(
        `/api/organizations/${organizationId}/reports/general-ledger?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }
      setLedger(data.ledger ?? []);
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("subtitle", { org: organizationName })}
        </p>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleFilter}
            className="grid gap-4 sm:grid-cols-4 sm:items-end"
          >
            <div className="space-y-1.5">
              <Label htmlFor="gl-account">{t("selectAccount")}</Label>
              <select
                id="gl-account"
                value={selectedAccountId}
                onChange={(e) => setSelectedAccountId(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="">{t("allAccounts")}</option>
                {accounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.code} — {acc.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gl-from">{t("fromDate")}</Label>
              <Input
                id="gl-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="gl-to">{t("toDate")}</Label>
              <Input
                id="gl-to"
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
        <div className="space-y-4">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      ) : ledger.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-sm text-slate-500">
            {tCommon("noData")}
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-6">
          {ledger.map((accountLedger) => (
            <Card key={accountLedger.accountId}>
              <CardHeader className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-sm font-semibold text-[#0f2744]">
                    {accountLedger.accountCode}
                  </span>
                  <CardTitle>{accountLedger.accountName}</CardTitle>
                  <Badge variant="outline">
                    {tTypes(
                      accountLedger.accountType as
                        | "ASSET"
                        | "LIABILITY"
                        | "EQUITY"
                        | "REVENUE"
                        | "EXPENSE"
                    )}
                  </Badge>
                </div>

                <div className="flex flex-wrap gap-4 text-xs text-slate-600 tabular-nums">
                  <span>
                    {t("openingBalance")}:{" "}
                    <strong className="text-slate-900">
                      {currency} {accountLedger.openingBalance}
                    </strong>
                  </span>
                  <span>
                    {t("closingBalance")}:{" "}
                    <strong className="text-slate-900">
                      {currency} {accountLedger.closingBalance}
                    </strong>
                  </span>
                </div>
              </CardHeader>

              <CardContent className="p-0">
                {accountLedger.transactions.length === 0 ? (
                  <p className="p-4 text-sm text-slate-400">
                    {t("noTransactions")}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                        <tr>
                          <th className="px-4 py-2.5">{tCommon("date")}</th>
                          <th className="px-4 py-2.5">Entry #</th>
                          <th className="px-4 py-2.5">
                            {tCommon("reference")}
                          </th>
                          <th className="px-4 py-2.5">
                            {tCommon("description")}
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            {tCommon("debit")}
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            {tCommon("credit")}
                          </th>
                          <th className="px-4 py-2.5 text-right">
                            {t("runningBalance")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {accountLedger.transactions.map((tx, idx) => (
                          <tr key={`${tx.entryId}-${idx}`}>
                            <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                              {dateFormatter.format(new Date(tx.entryDate))}
                            </td>
                            <td className="px-4 py-2.5 font-mono text-xs font-medium text-[#0f2744]">
                              {tx.entryNumber}
                            </td>
                            <td className="px-4 py-2.5 text-xs text-slate-500">
                              {tx.reference ?? "—"}
                            </td>
                            <td className="px-4 py-2.5 text-slate-700">
                              {tx.description}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              {tx.debit}
                            </td>
                            <td className="px-4 py-2.5 text-right tabular-nums">
                              {tx.credit}
                            </td>
                            <td className="px-4 py-2.5 text-right font-medium tabular-nums text-slate-900">
                              {tx.runningBalance}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
