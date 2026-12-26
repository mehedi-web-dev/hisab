"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Camera, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface QuickAccountOption {
  id: string;
  code: string;
  name: string;
  type: string;
}

interface QuickTransactionSheetProps {
  open: boolean;
  onClose: () => void;
  organizationId: string;
  currency: string;
  accounts: QuickAccountOption[];
  canApprove: boolean;
}

export function QuickTransactionSheet({
  open,
  onClose,
  organizationId,
  currency,
  accounts,
  canApprove,
}: QuickTransactionSheetProps) {
  const t = useTranslations("home");
  const router = useRouter();

  const [txType, setTxType] = useState<"INCOME" | "EXPENSE">("EXPENSE");
  const [amount, setAmount] = useState("");
  const [categoryAccountId, setCategoryAccountId] = useState("");
  const [paymentAccountId, setPaymentAccountId] = useState("");
  const [description, setDescription] = useState("");
  const [dateTime, setDateTime] = useState(() => {
    const now = new Date();
    const offset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - offset).toISOString().slice(0, 16);
  });
  const [reference, setReference] = useState("");
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const paymentAccounts = useMemo(
    () => accounts.filter((a) => a.type === "ASSET"),
    [accounts]
  );

  const categoryAccounts = useMemo(
    () =>
      accounts.filter((a) =>
        txType === "INCOME" ? a.type === "REVENUE" : a.type === "EXPENSE"
      ),
    [accounts, txType]
  );

  const effectivePaymentId =
    paymentAccountId && paymentAccounts.some((a) => a.id === paymentAccountId)
      ? paymentAccountId
      : (paymentAccounts[0]?.id ?? "");

  const effectiveCategoryId =
    categoryAccountId && categoryAccounts.some((a) => a.id === categoryAccountId)
      ? categoryAccountId
      : (categoryAccounts[0]?.id ?? "");

  if (!open) {
    return null;
  }

  const hasRequiredAccounts =
    paymentAccounts.length > 0 && categoryAccounts.length > 0;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsedAmount = Number(amount);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError(t("invalidAmount"));
      return;
    }

    if (!effectivePaymentId || !effectiveCategoryId) {
      setError(t("selectBothAccounts"));
      return;
    }

    const fixedAmount = parsedAmount.toFixed(2);
    const entryDateIso = dateTime
      ? new Date(dateTime).toISOString()
      : new Date().toISOString();

    const lines =
      txType === "INCOME"
        ? [
            {
              accountId: effectivePaymentId,
              description: description.trim() || t("newIncome"),
              debit: fixedAmount,
              credit: "0.00",
            },
            {
              accountId: effectiveCategoryId,
              description: description.trim() || t("newIncome"),
              debit: "0.00",
              credit: fixedAmount,
            },
          ]
        : [
            {
              accountId: effectiveCategoryId,
              description: description.trim() || t("newExpense"),
              debit: fixedAmount,
              credit: "0.00",
            },
            {
              accountId: effectivePaymentId,
              description: description.trim() || t("newExpense"),
              debit: "0.00",
              credit: fixedAmount,
            },
          ];

    setSubmitting(true);
    try {
      const createRes = await fetch(
        `/api/organizations/${organizationId}/journal-entries`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            entryDate: entryDateIso,
            description:
              description.trim() ||
              (txType === "INCOME" ? t("newIncome") : t("newExpense")),
            reference: reference.trim() || attachmentName || undefined,
            lines,
          }),
        }
      );

      const createData = (await createRes.json()) as {
        error?: string;
        entry?: { id: string };
      };

      if (!createRes.ok || !createData.entry?.id) {
        setError(createData.error ?? "Failed to create transaction.");
        return;
      }

      if (canApprove) {
        const postRes = await fetch(
          `/api/organizations/${organizationId}/journal-entries/${createData.entry.id}/post`,
          { method: "POST" }
        );
        if (!postRes.ok) {
          const postData = (await postRes.json()) as { error?: string };
          setError(postData.error ?? "Saved draft, but could not post.");
          router.refresh();
          return;
        }
      }

      setAmount("");
      setDescription("");
      setReference("");
      setAttachmentName(null);
      router.refresh();
      onClose();
    } catch {
      setError("Network error while saving transaction.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center">
      <div
        className="fixed inset-0 bg-slate-900/50 backdrop-blur-[1px]"
        onClick={onClose}
      />
      <div className="relative z-10 max-h-[88vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 pb-10 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-slate-300 sm:hidden" />

        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">
            {t("addTransaction")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Income / Expense Segmented Toggle */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setTxType("INCOME");
              setCategoryAccountId("");
            }}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all ${
              txType === "INCOME"
                ? "bg-emerald-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t("newIncome")}
          </button>
          <button
            type="button"
            onClick={() => {
              setTxType("EXPENSE");
              setCategoryAccountId("");
            }}
            className={`min-h-[42px] rounded-xl text-sm font-semibold transition-all ${
              txType === "EXPENSE"
                ? "bg-red-600 text-white shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {t("newExpense")}
          </button>
        </div>

        {!hasRequiredAccounts ? (
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            {t("missingAccounts")}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
                {error}
              </div>
            )}

            <div>
              <Label htmlFor="quick-amount">
                {t("amount")} ({currency})
              </Label>
              <Input
                id="quick-amount"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0.01"
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                required
                className="mt-1 h-12 text-lg font-semibold"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="quick-category">{t("category")}</Label>
                <select
                  id="quick-category"
                  value={effectiveCategoryId}
                  onChange={(e) => setCategoryAccountId(e.target.value)}
                  className="mt-1 flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {categoryAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <Label htmlFor="quick-payment">{t("paymentAccount")}</Label>
                <select
                  id="quick-payment"
                  value={effectivePaymentId}
                  onChange={(e) => setPaymentAccountId(e.target.value)}
                  className="mt-1 flex h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  {paymentAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.code} · {acc.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <Label htmlFor="quick-desc">{t("description")}</Label>
              <Input
                id="quick-desc"
                type="text"
                placeholder={t("descriptionPlaceholder")}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="mt-1 h-11"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="quick-date">{t("dateTime")}</Label>
                <Input
                  id="quick-date"
                  type="datetime-local"
                  value={dateTime}
                  onChange={(e) => setDateTime(e.target.value)}
                  className="mt-1 h-11"
                />
              </div>

              <div>
                <Label htmlFor="quick-ref">{t("receiptOptional")}</Label>
                <Input
                  id="quick-ref"
                  type="text"
                  placeholder={t("receiptPlaceholder")}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="mt-1 h-11"
                />
              </div>
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300 px-3.5 py-2.5 text-xs font-medium text-slate-600 hover:bg-slate-50">
                <Camera className="h-4 w-4 text-blue-700" />
                <span>
                  {attachmentName ? attachmentName : t("attachImage")}
                </span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="sr-only"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      setAttachmentName(file.name);
                    }
                  }}
                />
              </label>
            </div>

            <Button
              type="submit"
              disabled={submitting}
              className={`h-12 w-full rounded-2xl text-sm font-semibold text-white ${
                txType === "INCOME"
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-blue-700 hover:bg-blue-800"
              }`}
            >
              <Plus className="h-4 w-4" />
              {submitting
                ? t("saving")
                : canApprove
                  ? t("saveTransaction")
                  : t("saveAsDraft")}
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
