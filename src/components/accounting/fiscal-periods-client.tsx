"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Lock, Plus, Unlock } from "lucide-react";
import { FiscalPeriodStatus } from "@/lib/accounting/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface FiscalPeriodItem {
  id: string;
  fiscalYear: number;
  periodNumber: number;
  name: string;
  startDate: string;
  endDate: string;
  status: FiscalPeriodStatus;
}

interface FiscalPeriodsClientProps {
  organizationId: string;
  organizationName: string;
  canManagePeriods: boolean;
  initialPeriods: FiscalPeriodItem[];
}

export function FiscalPeriodsClient({
  organizationId,
  organizationName,
  canManagePeriods,
  initialPeriods,
}: FiscalPeriodsClientProps) {
  const t = useTranslations("accounting.fiscalPeriods");
  const tStatuses = useTranslations("accounting.periodStatuses");
  const tCommon = useTranslations("accounting.common");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [periods, setPeriods] = useState<FiscalPeriodItem[]>(initialPeriods);
  const [showCreate, setShowCreate] = useState(false);

  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [periodNumber, setPeriodNumber] = useState("1");
  const [name, setName] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const [confirmAction, setConfirmAction] = useState<{
    type: "close" | "reopen";
    period: FiscalPeriodItem;
  } | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  );

  async function refreshPeriods() {
    const res = await fetch(
      `/api/organizations/${organizationId}/fiscal-periods`
    );
    if (res.ok) {
      const data = await res.json();
      setPeriods(data.periods ?? []);
    }
  }

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManagePeriods) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/organizations/${organizationId}/fiscal-periods`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            fiscalYear: Number(fiscalYear),
            periodNumber: Number(periodNumber),
            name,
            startDate,
            endDate,
          }),
        }
      );

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }

      await refreshPeriods();
      setShowCreate(false);
      setName("");
      setFeedback(t("createdSuccess"));
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmAction || !canManagePeriods) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const endpoint =
        confirmAction.type === "close" ? "close" : "reopen";
      const res = await fetch(
        `/api/organizations/${organizationId}/fiscal-periods/${confirmAction.period.id}/${endpoint}`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }

      await refreshPeriods();
      setConfirmAction(null);
      setFeedback(
        confirmAction.type === "close"
          ? t("closedSuccess")
          : t("reopenedSuccess")
      );
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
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

        {canManagePeriods && (
          <Button onClick={() => setShowCreate((prev) => !prev)}>
            <Plus className="h-4 w-4" />
            {t("createButton")}
          </Button>
        )}
      </div>

      {!canManagePeriods && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {tCommon("readOnlyNotice")}
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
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

      {showCreate && canManagePeriods && (
        <Card>
          <CardHeader>
            <CardTitle>{t("createTitle")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="fp-year">{t("fiscalYear")}</Label>
                  <Input
                    id="fp-year"
                    type="number"
                    min={2000}
                    max={2100}
                    value={fiscalYear}
                    onChange={(e) => setFiscalYear(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fp-num">{t("periodNumber")}</Label>
                  <Input
                    id="fp-num"
                    type="number"
                    min={0}
                    max={12}
                    value={periodNumber}
                    onChange={(e) => setPeriodNumber(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fp-name">{t("name")}</Label>
                  <Input
                    id="fp-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="fp-start">{t("startDate")}</Label>
                  <Input
                    id="fp-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fp-end">{t("endDate")}</Label>
                  <Input
                    id="fp-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowCreate(false)}
                >
                  {tCommon("cancel")}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {tRootCommon("create")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="p-0">
          {periods.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tCommon("noData")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{t("fiscalYear")}</th>
                    <th className="px-4 py-3">{t("periodNumber")}</th>
                    <th className="px-4 py-3">{t("name")}</th>
                    <th className="px-4 py-3">{t("startDate")}</th>
                    <th className="px-4 py-3">{t("endDate")}</th>
                    <th className="px-4 py-3">{tCommon("status")}</th>
                    {canManagePeriods && (
                      <th className="px-4 py-3 text-right">
                        {tCommon("actions")}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {periods.map((period) => (
                    <tr key={period.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium">
                        {period.fiscalYear}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {period.periodNumber}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {period.name}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {dateFormatter.format(new Date(period.startDate))}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                        {dateFormatter.format(new Date(period.endDate))}
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            period.status === FiscalPeriodStatus.OPEN
                              ? "success"
                              : "muted"
                          }
                        >
                          {tStatuses(period.status)}
                        </Badge>
                      </td>
                      {canManagePeriods && (
                        <td className="px-4 py-3 text-right">
                          {period.status === FiscalPeriodStatus.OPEN ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConfirmAction({ type: "close", period })
                              }
                            >
                              <Lock className="h-3.5 w-3.5" />
                              {t("closePeriod")}
                            </Button>
                          ) : period.status === FiscalPeriodStatus.CLOSED ? (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setConfirmAction({ type: "reopen", period })
                              }
                            >
                              <Unlock className="h-3.5 w-3.5" />
                              {t("reopenPeriod")}
                            </Button>
                          ) : null}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "close"
            ? t("closeConfirmTitle")
            : t("reopenConfirmTitle")
        }
        description={
          confirmAction?.type === "close"
            ? t("closeConfirmDesc", { name: confirmAction.period.name })
            : t("reopenConfirmDesc", { name: confirmAction?.period.name ?? "" })
        }
        confirmLabel={tCommon("confirm")}
        cancelLabel={tCommon("cancel")}
        loading={submitting}
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      />
    </div>
  );
}
