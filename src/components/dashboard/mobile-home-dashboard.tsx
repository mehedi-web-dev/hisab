"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Bell,
  Landmark,
  Minus,
  MoreVertical,
  Plus,
  Search,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import {
  QuickTransactionSheet,
  type QuickAccountOption,
} from "@/components/dashboard/quick-transaction-sheet";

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
  balance: string;
}

interface MobileHomeDashboardProps {
  organizationId: string;
  currency: string;
  draftCount: number;
  metricsByPeriod: {
    today: PeriodMetrics;
    monthly: PeriodMetrics;
    total: PeriodMetrics;
  };
  previousMonth: {
    income: string;
    expense: string;
  };
  transactions: DashboardTransactionItem[];
  accounts: QuickAccountOption[];
  canCreateTransaction: boolean;
  canApproveTransaction: boolean;
}

type PeriodFilter = "today" | "monthly" | "total";

function computeComparisonPct(currentStr: string, previousStr: string): {
  pct: number;
  direction: "up" | "down" | "flat";
} {
  const cur = Number(currentStr) || 0;
  const prev = Number(previousStr) || 0;
  if (prev === 0) {
    if (cur === 0) return { pct: 0, direction: "flat" };
    return { pct: 100, direction: cur > 0 ? "up" : "down" };
  }
  const raw = ((cur - prev) / Math.abs(prev)) * 100;
  if (Math.abs(raw) < 0.05) return { pct: 0, direction: "flat" };
  return {
    pct: Math.round(Math.abs(raw) * 10) / 10,
    direction: raw >= 0 ? "up" : "down",
  };
}

export function MobileHomeDashboard({
  organizationId,
  currency,
  draftCount,
  metricsByPeriod,
  previousMonth,
  transactions,
  accounts,
  canCreateTransaction,
  canApproveTransaction,
}: MobileHomeDashboardProps) {
  const t = useTranslations("home");
  const locale = useLocale();
  const [period, setPeriod] = useState<PeriodFilter>("total");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [showComparison, setShowComparison] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  const activeMetrics = metricsByPeriod[period];

  const incomeComp = useMemo(
    () =>
      computeComparisonPct(metricsByPeriod.monthly.income, previousMonth.income),
    [metricsByPeriod.monthly.income, previousMonth.income]
  );
  const expenseComp = useMemo(
    () =>
      computeComparisonPct(
        metricsByPeriod.monthly.expense,
        previousMonth.expense
      ),
    [metricsByPeriod.monthly.expense, previousMonth.expense]
  );

  const currentMonthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
        month: "long",
      }).format(new Date()),
    [locale]
  );

  const categories = useMemo(() => {
    const map = new Map<string, { id: string; name: string; count: number }>();
    for (const tx of transactions) {
      if (!tx.categoryId) continue;
      const existing = map.get(tx.categoryId);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(tx.categoryId, {
          id: tx.categoryId,
          name: tx.categoryName,
          count: 1,
        });
      }
    }
    return Array.from(map.values());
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
    const groups = new Map<
      string,
      {
        items: DashboardTransactionItem[];
        incomeSum: number;
        expenseSum: number;
      }
    >();
    for (const tx of filteredTransactions) {
      const dateKey = tx.entryDate.slice(0, 10);
      const existing = groups.get(dateKey) ?? {
        items: [],
        incomeSum: 0,
        expenseSum: 0,
      };
      existing.items.push(tx);
      const amt = Number(tx.amount) || 0;
      if (tx.kind === "INCOME") existing.incomeSum += amt;
      if (tx.kind === "EXPENSE") existing.expenseSum += amt;
      groups.set(dateKey, existing);
    }
    return Array.from(groups.entries());
  }, [filteredTransactions]);

  const formatDateHeading = (isoDate: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
      day: "numeric",
      month: "long",
      year: "numeric",
    }).format(new Date(`${isoDate}T00:00:00Z`));

  const formatTime = (isoDateTime: string) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(isoDateTime));

  return (
    <div className="mx-auto max-w-3xl space-y-3 lg:max-w-5xl">
      {/* Income / Expense vs Last Month Comparison Card */}
      {showComparison && (
        <div className="relative rounded-2xl border border-slate-100 bg-white px-4 py-3 shadow-2xs">
          <button
            type="button"
            onClick={() => setShowComparison(false)}
            aria-label="Dismiss"
            className="absolute top-2.5 right-2.5 flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
          >
            <X className="h-3 w-3" />
          </button>

          <div className="grid grid-cols-2 divide-x divide-slate-200 pr-6 text-center">
            <div className="flex flex-col justify-between px-1.5">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-slate-600">
                {incomeComp.direction === "up" ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 shrink-0 text-red-500" />
                )}
                <span className="truncate">{t("incomeVsLastMonth")}</span>
              </div>
              <p
                className={`mt-1 text-sm font-bold ${
                  incomeComp.direction === "down"
                    ? "text-red-500"
                    : "text-emerald-600"
                }`}
              >
                {incomeComp.direction === "flat"
                  ? t("noChange")
                  : incomeComp.direction === "up"
                    ? t("increase", { pct: incomeComp.pct })
                    : t("decrease", { pct: incomeComp.pct })}
              </p>
            </div>

            <div className="flex flex-col justify-between px-1.5">
              <div className="flex items-center justify-center gap-1 text-[11px] font-medium text-slate-600">
                {expenseComp.direction === "up" ? (
                  <TrendingUp className="h-3.5 w-3.5 shrink-0 text-red-500" />
                ) : (
                  <TrendingDown className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                )}
                <span className="truncate">{t("expenseVsLastMonth")}</span>
              </div>
              <p
                className={`mt-1 text-sm font-bold ${
                  expenseComp.direction === "up"
                    ? "text-red-500"
                    : "text-emerald-600"
                }`}
              >
                {expenseComp.direction === "flat"
                  ? t("noChange")
                  : expenseComp.direction === "up"
                    ? t("increase", { pct: expenseComp.pct })
                    : t("decrease", { pct: expenseComp.pct })}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Draft Reminder Strip (only when real draft entries exist) */}
      {draftCount > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#fff8e1] px-3.5 py-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600">
              <Bell className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
            </span>
            <p className="truncate text-xs font-medium text-amber-900">
              {t("draftsPending", { count: draftCount })}
            </p>
          </div>
          <Link
            href="/accounting/journal-entries"
            className="shrink-0 rounded-full bg-amber-500 px-3.5 py-1 text-xs font-semibold text-white hover:bg-amber-600"
          >
            {t("review")}
          </Link>
        </div>
      )}

      {/* Today / Current Month / Total Summary Card */}
      <div className="rounded-2xl border border-slate-100 bg-white p-3.5 shadow-2xs sm:p-4">
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { key: "today", label: t("today") },
              { key: "monthly", label: currentMonthLabel },
              { key: "total", label: t("total") },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setPeriod(tab.key)}
              className={`min-h-[38px] rounded-xl px-2 text-xs font-semibold transition-colors sm:text-sm ${
                period === tab.key
                  ? "bg-[#1a73e8] text-white shadow-2xs"
                  : "border border-slate-100 bg-slate-50/70 text-slate-700 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div>
            <p className="text-xs font-medium text-emerald-600">
              {t("income")}
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-emerald-600 sm:text-lg">
              {formatLocaleAmount(activeMetrics.income, locale)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-red-500">{t("expense")}</p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-red-500 sm:text-lg">
              {formatLocaleAmount(activeMetrics.expense, locale)}
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#1a73e8]">
              {t("remaining")}
            </p>
            <p className="mt-0.5 text-base font-bold tabular-nums text-[#1a73e8] sm:text-lg">
              {formatLocaleAmount(activeMetrics.balance, locale)}
            </p>
          </div>
        </div>
      </div>

      {/* Category Filter Pills + Blue 3-Dot Action */}
      {categories.length > 0 && (
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto rounded-2xl border border-slate-100 bg-white px-2.5 py-2 shadow-2xs">
            <button
              type="button"
              onClick={() => setSelectedCategory("ALL")}
              aria-label={t("allCategories")}
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition-colors ${
                selectedCategory === "ALL"
                  ? "border-[#1a73e8] bg-[#eef4ff] text-[#1a73e8]"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <Search className="h-3.5 w-3.5" />
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() =>
                  setSelectedCategory((prev) =>
                    prev === cat.id ? "ALL" : cat.id
                  )
                }
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  selectedCategory === cat.id
                    ? "bg-[#1a73e8] text-white"
                    : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                }`}
              >
                {cat.name} {cat.count}
              </button>
            ))}
          </div>

          <Link
            href="/accounting/accounts"
            aria-label={t("viewAllEntries")}
            className="flex h-11 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1a73e8] text-white shadow-2xs hover:bg-blue-700"
          >
            <MoreVertical className="h-4 w-4" />
          </Link>
        </div>
      )}

      {/* Search Input */}
      <div className="relative rounded-2xl border border-slate-100 bg-white shadow-2xs">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder={t("searchPlaceholder")}
          className="h-11 w-full rounded-2xl bg-transparent pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
      </div>

      {/* Date-Wise Grouped Transaction Cards */}
      {groupedByDate.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white py-10 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
            <Landmark className="h-6 w-6" />
          </div>
          <p className="mt-3 text-sm font-semibold text-slate-800">
            {t("noTransactions")}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {t("noTransactionsHint")}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {groupedByDate.map(([dateKey, group]) => {
            const net = group.incomeSum - group.expenseSum;
            return (
              <div key={dateKey} className="space-y-2">
                <div className="flex items-center justify-between px-1 text-xs">
                  <span className="font-medium text-slate-500">
                    {formatDateHeading(dateKey)}
                  </span>
                  <div className="flex items-center gap-2.5 font-semibold tabular-nums">
                    <span className="text-slate-500">{t("dailyTotal")}</span>
                    <span className="text-emerald-600">
                      {formatLocaleAmount(group.incomeSum.toFixed(2), locale)}
                    </span>
                    <span className="text-red-500">
                      {formatLocaleAmount(group.expenseSum.toFixed(2), locale)}
                    </span>
                    <span className="text-[#1a73e8]">
                      {formatLocaleAmount(net.toFixed(2), locale)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {group.items.map((tx) => {
                    const isIncome = tx.kind === "INCOME";
                    const isExpense = tx.kind === "EXPENSE";
                    const cardTone = isExpense
                      ? "bg-[#fdf6f6] border-[#f8e7e7]"
                      : isIncome
                        ? "bg-[#f3faf6] border-[#dcf3e6]"
                        : "bg-white border-slate-100";

                    return (
                      <Link
                        key={tx.id}
                        href="/accounting/journal-entries"
                        className={`block rounded-2xl border p-3.5 transition-colors hover:brightness-[0.98] ${cardTone}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex rounded-full bg-white/90 px-2.5 py-0.5 text-xs font-medium text-slate-700 shadow-2xs">
                            {tx.categoryName}
                          </span>
                          <span
                            className={`text-base font-bold tabular-nums ${
                              isIncome
                                ? "text-emerald-600"
                                : isExpense
                                  ? "text-red-500"
                                  : "text-slate-800"
                            }`}
                          >
                            {formatLocaleAmount(tx.amount, locale)}
                          </span>
                        </div>

                        <p className="mt-2 truncate text-sm font-medium text-slate-800">
                          {t("descriptionPrefix")} {tx.description}
                        </p>

                        <div className="mt-2 flex items-center justify-between text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1.5">
                            <span
                              className={`flex h-4 w-4 items-center justify-center rounded-full ${
                                isIncome
                                  ? "bg-emerald-100 text-emerald-700"
                                  : isExpense
                                    ? "bg-red-100 text-red-600"
                                    : "bg-slate-200 text-slate-600"
                              }`}
                            >
                              {isIncome ? (
                                <Plus className="h-2.5 w-2.5" />
                              ) : (
                                <Minus className="h-2.5 w-2.5" />
                              )}
                            </span>
                            <span>{formatTime(tx.entryDate)}</span>
                            <span className="text-slate-400">
                              · {currency}
                            </span>
                          </span>
                          <MoreVertical className="h-4 w-4 text-slate-400" />
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Floating Blue + Button */}
      {canCreateTransaction && (
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          aria-label={t("addTransaction")}
          className="fixed right-4 bottom-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#1a73e8] text-white shadow-lg transition-transform hover:bg-blue-700 active:scale-95 lg:right-8 lg:bottom-8 print:hidden"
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
