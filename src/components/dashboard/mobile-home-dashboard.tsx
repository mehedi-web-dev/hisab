"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Landmark,
  Plus,
  Search,
  Store,
  UserCheck,
  Wallet,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import {
  QuickTransactionSheet,
  type QuickAccountOption,
} from "@/components/dashboard/quick-transaction-sheet";
import { Card, CardContent } from "@/components/ui/card";

export interface DashboardTransactionItem {
  id: string;
  entryNumber: string;
  entryDate: string;
  description: string;
  reference: string | null;
  kind: "INCOME" | "EXPENSE" | "OTHER";
  amount: string;
  categoryId: string | null;
  categoryName: string;
}

export interface PeriodMetrics {
  income: string;
  expense: string;
}

interface MobileHomeDashboardProps {
  organizationId: string;
  organizationName: string;
  currency: string;
  cashBalance: string;
  totalReceivables: string;
  totalPayables: string;
  metricsByPeriod: {
    today: PeriodMetrics;
    monthly: PeriodMetrics;
    total: PeriodMetrics;
  };
  transactions: DashboardTransactionItem[];
  accounts: QuickAccountOption[];
  canCreateTransaction: boolean;
  canApproveTransaction: boolean;
}

type PeriodFilter = "today" | "monthly" | "total";

export function MobileHomeDashboard({
  organizationId,
  organizationName,
  currency,
  cashBalance,
  totalReceivables,
  totalPayables,
  metricsByPeriod,
  transactions,
  accounts,
  canCreateTransaction,
  canApproveTransaction,
}: MobileHomeDashboardProps) {
  const t = useTranslations("home");
  const locale = useLocale();
  const [period, setPeriod] = useState<PeriodFilter>("monthly");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [sheetOpen, setSheetOpen] = useState(false);

  const activeMetrics = metricsByPeriod[period];

  const incomeNum = Math.max(0, Number(activeMetrics.income) || 0);
  const expenseNum = Math.max(0, Number(activeMetrics.expense) || 0);
  const totalFlow = incomeNum + expenseNum;
  const incomePct = totalFlow > 0 ? Math.round((incomeNum / totalFlow) * 100) : 50;

  const categories = useMemo(() => {
    const map = new Map<string, string>();
    for (const tx of transactions) {
      if (tx.categoryId) {
        map.set(tx.categoryId, tx.categoryName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const todayKey = now.toISOString().slice(0, 10);
    const monthKey = now.toISOString().slice(0, 7);
    const q = searchQuery.trim().toLowerCase();

    return transactions.filter((tx) => {
      const txDay = tx.entryDate.slice(0, 10);
      const txMonth = tx.entryDate.slice(0, 7);
      if (period === "today" && txDay !== todayKey) return false;
      if (period === "monthly" && txMonth !== monthKey) return false;
      if (selectedCategory !== "ALL" && tx.categoryId !== selectedCategory) {
        return false;
      }
      if (q) {
        const hay =
          `${tx.description} ${tx.entryNumber} ${tx.reference ?? ""} ${tx.categoryName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [transactions, period, selectedCategory, searchQuery]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, DashboardTransactionItem[]>();
    for (const tx of filteredTransactions) {
      const dateKey = tx.entryDate.slice(0, 10);
      const existing = groups.get(dateKey) ?? [];
      existing.push(tx);
      groups.set(dateKey, existing);
    }
    return Array.from(groups.entries());
  }, [filteredTransactions]);

  const formatDateHeading = (isoDate: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
      weekday: "short",
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(`${isoDate}T00:00:00Z`));

  return (
    <div className="space-y-4">
      {/* Period Switcher + Organization Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {organizationName}
          </p>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
            {t("balance")}
          </h1>
        </div>

        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
          {(["today", "monthly", "total"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setPeriod(tab)}
              className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors ${
                period === tab
                  ? "bg-blue-700 text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {t(tab)}
            </button>
          ))}
        </div>
      </div>

      {/* Balance + Income / Expense Hero Card */}
      <Card className="border-slate-200/90 bg-white">
        <CardContent className="p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-blue-50 text-blue-700">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">
                  {t("balance")}
                </p>
                <p className="text-2xl font-bold tracking-tight text-blue-700">
                  {currency} {formatLocaleAmount(cashBalance, locale)}
                </p>
              </div>
            </div>
            <Link
              href="/accounting/journal-entries"
              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
            >
              {t("viewAllEntries")}
            </Link>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                <ArrowDownLeft className="h-3.5 w-3.5" />
                <span>{t("income")}</span>
              </div>
              <p className="mt-1 text-base font-bold text-emerald-700 sm:text-lg">
                {currency} {formatLocaleAmount(activeMetrics.income, locale)}
              </p>
            </div>

            <div className="rounded-2xl border border-red-100 bg-red-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-medium text-red-700">
                <ArrowUpRight className="h-3.5 w-3.5" />
                <span>{t("expense")}</span>
              </div>
              <p className="mt-1 text-base font-bold text-red-700 sm:text-lg">
                {currency} {formatLocaleAmount(activeMetrics.expense, locale)}
              </p>
            </div>
          </div>

          {/* Income vs Expense Comparison Bar */}
          <div className="mt-4">
            <div className="mb-1.5 flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span>{t("incomeVsExpense")}</span>
              <span>
                {incomePct}% / {100 - incomePct}%
              </span>
            </div>
            <div className="flex h-2 w-full overflow-hidden rounded-full bg-red-100">
              <div
                className="bg-emerald-500 transition-all"
                style={{ width: `${incomePct}%` }}
              />
            </div>
          </div>

          {/* Receivables & Payables Quick Links */}
          <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3">
            <Link
              href="/contacts/customers"
              className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <UserCheck className="h-3.5 w-3.5 text-blue-700" />
                {t("receivables")}
              </span>
              <span className="font-semibold text-slate-900">
                {currency} {formatLocaleAmount(totalReceivables, locale)}
              </span>
            </Link>
            <Link
              href="/contacts/vendors"
              className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-xs hover:bg-slate-100"
            >
              <span className="flex items-center gap-1.5 font-medium text-slate-600">
                <Store className="h-3.5 w-3.5 text-blue-700" />
                {t("payables")}
              </span>
              <span className="font-semibold text-slate-900">
                {currency} {formatLocaleAmount(totalPayables, locale)}
              </span>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Search & Category Filter Pills */}
      <div className="space-y-2.5">
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t("searchPlaceholder")}
            className="h-11 w-full rounded-2xl border border-slate-200 bg-white pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none"
          />
        </div>

        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                selectedCategory === "ALL"
                  ? "bg-blue-700 text-white"
                  : "border border-slate-200 bg-white text-slate-600"
              }`}
            >
              {t("allCategories")}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-blue-700 text-white"
                    : "border border-slate-200 bg-white text-slate-600"
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Date-Wise Grouped Transaction Cards */}
      {groupedByDate.length === 0 ? (
        <Card>
          <CardContent className="flex flex-col items-center justify-center py-10 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Landmark className="h-6 w-6" />
            </div>
            <p className="mt-3 text-sm font-semibold text-slate-800">
              {t("noTransactions")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {t("noTransactionsHint")}
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {groupedByDate.map(([dateKey, items]) => (
            <div key={dateKey} className="space-y-2">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {formatDateHeading(dateKey)}
              </h2>
              <div className="space-y-2">
                {items.map((tx) => {
                  const isIncome = tx.kind === "INCOME";
                  const isExpense = tx.kind === "EXPENSE";
                  return (
                    <Link
                      key={tx.id}
                      href="/accounting/journal-entries"
                      className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs transition-colors hover:bg-slate-50"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                            isIncome
                              ? "bg-emerald-50 text-emerald-700"
                              : isExpense
                                ? "bg-red-50 text-red-700"
                                : "bg-blue-50 text-blue-700"
                          }`}
                        >
                          {isIncome ? (
                            <ArrowDownLeft className="h-5 w-5" />
                          ) : isExpense ? (
                            <ArrowUpRight className="h-5 w-5" />
                          ) : (
                            <Landmark className="h-5 w-5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {tx.description}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {tx.categoryName} · {tx.entryNumber}
                            {tx.reference ? ` · ${tx.reference}` : ""}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <p
                          className={`text-sm font-bold ${
                            isIncome
                              ? "text-emerald-600"
                              : isExpense
                                ? "text-red-600"
                                : "text-slate-800"
                          }`}
                        >
                          {isIncome ? "+" : isExpense ? "-" : ""}
                          {currency} {formatLocaleAmount(tx.amount, locale)}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Floating Action Button for Adding Transactions */}
      {canCreateTransaction && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={t("addTransaction")}
          className="fixed right-4 bottom-20 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-blue-700 text-white shadow-lg transition-transform hover:bg-blue-800 active:scale-95 lg:right-8 lg:bottom-8 print:hidden"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}

      <QuickTransactionSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        organizationId={organizationId}
        currency={currency}
        accounts={accounts}
        canApprove={canApproveTransaction}
      />
    </div>
  );
}
