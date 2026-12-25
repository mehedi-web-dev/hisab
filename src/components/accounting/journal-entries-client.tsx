"use client";

import { useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  CheckCircle2,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
} from "lucide-react";
import {
  JournalEntryStatus,
  minorUnitsToFixed,
  parseDecimalToMinorUnits,
} from "@/lib/accounting/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface JournalEntrySummaryItem {
  id: string;
  entryNumber: string;
  entryType: string;
  entryDate: string;
  description: string;
  reference: string | null;
  status: JournalEntryStatus;
  totalDebit: string;
  totalCredit: string;
  reversedByEntryId: string | null;
}

export interface JournalEntryDetailItem extends JournalEntrySummaryItem {
  attachments: Array<{
    fileName: string;
    url: string;
    mimeType: string;
  }>;
  lines: Array<{
    id: string;
    accountId: string;
    lineNumber: number;
    description: string | null;
    debit: string;
    credit: string;
    currency: string;
  }>;
}

export interface SelectableAccount {
  id: string;
  code: string;
  name: string;
}

interface DraftLineState {
  accountId: string;
  description: string;
  debit: string;
  credit: string;
}

interface AttachmentState {
  fileName: string;
  url: string;
  mimeType: string;
}

interface JournalEntriesClientProps {
  organizationId: string;
  organizationName: string;
  currency: string;
  canWrite: boolean;
  canApprove: boolean;
  accounts: SelectableAccount[];
  initialEntries: JournalEntrySummaryItem[];
}

function getStatusBadgeVariant(status: JournalEntryStatus) {
  if (status === JournalEntryStatus.POSTED) return "success";
  if (status === JournalEntryStatus.REVERSED) return "secondary";
  return "muted";
}

export function JournalEntriesClient({
  organizationId,
  organizationName,
  currency,
  canWrite,
  canApprove,
  accounts,
  initialEntries,
}: JournalEntriesClientProps) {
  const t = useTranslations("accounting.journalEntries");
  const tStatuses = useTranslations("accounting.entryStatuses");
  const tCommon = useTranslations("accounting.common");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();

  const [entries, setEntries] = useState<JournalEntrySummaryItem[]>(initialEntries);
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const [showForm, setShowForm] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [entryDate, setEntryDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [reference, setReference] = useState("");
  const [description, setDescription] = useState("");
  const [lines, setLines] = useState<DraftLineState[]>([
    { accountId: "", description: "", debit: "0.00", credit: "0.00" },
    { accountId: "", description: "", debit: "0.00", credit: "0.00" },
  ]);
  const [attachments, setAttachments] = useState<AttachmentState[]>([]);

  const [viewingDetail, setViewingDetail] =
    useState<JournalEntryDetailItem | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    type: "post" | "reverse" | "delete";
    entry: JournalEntrySummaryItem;
  } | null>(null);
  const [reversalReason, setReversalReason] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-US", {
        dateStyle: "medium",
      }),
    [locale]
  );

  const filteredEntries = useMemo(() => {
    if (statusFilter === "ALL") return entries;
    return entries.filter((e) => e.status === statusFilter);
  }, [entries, statusFilter]);

  // Exact minor-unit totals for UI preview (authoritative check remains on backend)
  const totals = useMemo(() => {
    let debitUnits = BigInt(0);
    let creditUnits = BigInt(0);
    for (const line of lines) {
      debitUnits += parseDecimalToMinorUnits(line.debit || "0");
      creditUnits += parseDecimalToMinorUnits(line.credit || "0");
    }
    const diffUnits = debitUnits - creditUnits;
    const isBalanced = debitUnits > BigInt(0) && diffUnits === BigInt(0);
    return {
      totalDebit: minorUnitsToFixed(debitUnits),
      totalCredit: minorUnitsToFixed(creditUnits),
      difference: minorUnitsToFixed(diffUnits < BigInt(0) ? -diffUnits : diffUnits),
      isBalanced,
    };
  }, [lines]);

  async function refreshEntries() {
    const res = await fetch(
      `/api/organizations/${organizationId}/journal-entries`
    );
    if (res.ok) {
      const data = await res.json();
      setEntries(data.entries ?? []);
    }
  }

  function openCreateForm() {
    setEditingEntryId(null);
    setEntryDate(new Date().toISOString().slice(0, 10));
    setReference("");
    setDescription("");
    setLines([
      { accountId: "", description: "", debit: "0.00", credit: "0.00" },
      { accountId: "", description: "", debit: "0.00", credit: "0.00" },
    ]);
    setAttachments([]);
    setError(null);
    setShowForm(true);
  }

  async function openEditDraft(entryId: string) {
    setError(null);
    const res = await fetch(
      `/api/organizations/${organizationId}/journal-entries/${entryId}`
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? tRootCommon("errorGeneric"));
      return;
    }

    const detail: JournalEntryDetailItem = data.entry;
    if (detail.status !== JournalEntryStatus.DRAFT) {
      setError(t("postedImmutable"));
      return;
    }

    setEditingEntryId(detail.id);
    setEntryDate(detail.entryDate.slice(0, 10));
    setReference(detail.reference ?? "");
    setDescription(detail.description);
    setLines(
      detail.lines.map((l) => ({
        accountId: l.accountId,
        description: l.description ?? "",
        debit: l.debit,
        credit: l.credit,
      }))
    );
    setAttachments(detail.attachments ?? []);
    setShowForm(true);
  }

  async function openDetails(entryId: string) {
    setError(null);
    const res = await fetch(
      `/api/organizations/${organizationId}/journal-entries/${entryId}`
    );
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? tRootCommon("errorGeneric"));
      return;
    }
    setViewingDetail(data.entry);
  }

  async function handleSaveDraft(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite || !totals.isBalanced) return;

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const payload = {
        entryDate,
        description,
        reference: reference.trim() || null,
        attachments: attachments.filter((a) => a.fileName && a.url),
        lines: lines.map((l) => ({
          accountId: l.accountId,
          description: l.description.trim() || null,
          debit: l.debit || "0.00",
          credit: l.credit || "0.00",
        })),
      };

      const url = editingEntryId
        ? `/api/organizations/${organizationId}/journal-entries/${editingEntryId}`
        : `/api/organizations/${organizationId}/journal-entries`;

      const res = await fetch(url, {
        method: editingEntryId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }

      await refreshEntries();
      setShowForm(false);
      setFeedback(t("savedSuccess"));
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmAction() {
    if (!confirmAction) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const { type, entry } = confirmAction;
      let res: Response;

      if (type === "post") {
        res = await fetch(
          `/api/organizations/${organizationId}/journal-entries/${entry.id}/post`,
          { method: "POST" }
        );
      } else if (type === "reverse") {
        res = await fetch(
          `/api/organizations/${organizationId}/journal-entries/${entry.id}/reverse`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reason: reversalReason }),
          }
        );
      } else {
        res = await fetch(
          `/api/organizations/${organizationId}/journal-entries/${entry.id}`,
          { method: "DELETE" }
        );
      }

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }

      await refreshEntries();
      setConfirmAction(null);
      setReversalReason("");
      if (type === "post") setFeedback(t("postedSuccess"));
      else if (type === "reverse") setFeedback(t("reversedSuccess"));
      else setFeedback(t("deletedSuccess"));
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

        {canWrite && (
          <Button onClick={openCreateForm}>
            <Plus className="h-4 w-4" />
            {t("createButton")}
          </Button>
        )}
      </div>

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

      {/* Create / Edit Draft Form */}
      {showForm && canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingEntryId ? t("editTitle") : t("createTitle")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSaveDraft} className="space-y-5">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="je-date">{t("entryDate")}</Label>
                  <Input
                    id="je-date"
                    type="date"
                    value={entryDate}
                    onChange={(e) => setEntryDate(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="je-ref">{tCommon("reference")}</Label>
                  <Input
                    id="je-ref"
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="je-desc">{tCommon("description")}</Label>
                  <Input
                    id="je-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </div>
              </div>

              {/* Dynamic Journal Lines */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>{t("linesTitle")}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setLines((prev) => [
                        ...prev,
                        {
                          accountId: "",
                          description: "",
                          debit: "0.00",
                          credit: "0.00",
                        },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("addLine")}
                  </Button>
                </div>

                <div className="space-y-2">
                  {lines.map((line, index) => (
                    <div
                      key={index}
                      className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50/50 p-3 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-4">
                        <select
                          aria-label={t("account")}
                          value={line.accountId}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index ? { ...item, accountId: val } : item
                              )
                            );
                          }}
                          required
                          className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                        >
                          <option value="">{t("selectAccount")}</option>
                          {accounts.map((acc) => (
                            <option key={acc.id} value={acc.id}>
                              {acc.code} — {acc.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-3">
                        <Input
                          placeholder={t("lineDescription")}
                          value={line.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index
                                  ? { ...item, description: val }
                                  : item
                              )
                            );
                          }}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <Input
                          aria-label={tCommon("debit")}
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.debit}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      debit: val,
                                      credit:
                                        Number(val) > 0 ? "0.00" : item.credit,
                                    }
                                  : item
                              )
                            );
                          }}
                        />
                      </div>

                      <div className="sm:col-span-2">
                        <Input
                          aria-label={tCommon("credit")}
                          type="number"
                          step="0.01"
                          min="0"
                          value={line.credit}
                          onChange={(e) => {
                            const val = e.target.value;
                            setLines((prev) =>
                              prev.map((item, i) =>
                                i === index
                                  ? {
                                      ...item,
                                      credit: val,
                                      debit:
                                        Number(val) > 0 ? "0.00" : item.debit,
                                    }
                                  : item
                              )
                            );
                          }}
                        />
                      </div>

                      <div className="flex items-center justify-end sm:col-span-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          disabled={lines.length <= 2}
                          onClick={() =>
                            setLines((prev) =>
                              prev.filter((_, i) => i !== index)
                            )
                          }
                          aria-label={t("removeLine")}
                        >
                          <Trash2 className="h-4 w-4 text-slate-500" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Attachments metadata */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>{t("attachmentsLabel")}</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      setAttachments((prev) => [
                        ...prev,
                        { fileName: "", url: "", mimeType: "application/pdf" },
                      ])
                    }
                  >
                    <Plus className="h-3.5 w-3.5" />
                    {t("addAttachment")}
                  </Button>
                </div>

                {attachments.map((att, idx) => (
                  <div key={idx} className="grid gap-2 sm:grid-cols-3">
                    <Input
                      placeholder={t("fileName")}
                      value={att.fileName}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAttachments((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, fileName: val } : item
                          )
                        );
                      }}
                    />
                    <Input
                      placeholder={t("fileUrl")}
                      type="url"
                      value={att.url}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAttachments((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, url: val } : item
                          )
                        );
                      }}
                    />
                    <Input
                      placeholder={t("mimeType")}
                      value={att.mimeType}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAttachments((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, mimeType: val } : item
                          )
                        );
                      }}
                    />
                  </div>
                ))}
              </div>

              {/* Real-time Totals */}
              <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 sm:flex-row sm:items-center">
                <div className="flex flex-wrap gap-6 text-sm tabular-nums">
                  <div>
                    <span className="text-slate-500">{t("totalDebit")}: </span>
                    <span className="font-semibold text-slate-900">
                      {currency} {totals.totalDebit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{t("totalCredit")}: </span>
                    <span className="font-semibold text-slate-900">
                      {currency} {totals.totalCredit}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">
                      {tCommon("difference")}:{" "}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {currency} {totals.difference}
                    </span>
                  </div>
                </div>

                <Badge variant={totals.isBalanced ? "success" : "muted"}>
                  {totals.isBalanced
                    ? t("balancedReady")
                    : t("unbalancedWarning")}
                </Badge>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                >
                  {tCommon("cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={submitting || !totals.isBalanced}
                >
                  {editingEntryId ? t("updateDraft") : t("saveDraft")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {["ALL", "DRAFT", "POSTED", "REVERSED"].map((status) => (
          <Button
            key={status}
            variant={statusFilter === status ? "default" : "outline"}
            size="sm"
            onClick={() => setStatusFilter(status)}
          >
            {status === "ALL"
              ? tCommon("all")
              : tStatuses(status as JournalEntryStatus)}
          </Button>
        ))}
      </div>

      {/* Journal Entries Table */}
      <Card>
        <CardContent className="p-0">
          {filteredEntries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {tCommon("noData")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{t("entryNumber")}</th>
                    <th className="px-4 py-3">{t("entryDate")}</th>
                    <th className="px-4 py-3">{tCommon("description")}</th>
                    <th className="px-4 py-3 text-right">{tCommon("debit")}</th>
                    <th className="px-4 py-3">{tCommon("status")}</th>
                    <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((entry) => {
                    const isDraft = entry.status === JournalEntryStatus.DRAFT;
                    const isPosted = entry.status === JournalEntryStatus.POSTED;
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                          {entry.entryNumber}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-slate-600">
                          {dateFormatter.format(new Date(entry.entryDate))}
                        </td>
                        <td className="px-4 py-3">
                          <p className="font-medium text-slate-900">
                            {entry.description}
                          </p>
                          {entry.reference && (
                            <p className="text-xs text-slate-400">
                              {entry.reference}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right font-medium tabular-nums">
                          {currency} {entry.totalDebit}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={getStatusBadgeVariant(entry.status)}>
                            {tStatuses(entry.status)}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openDetails(entry.id)}
                              aria-label={tCommon("view")}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>

                            {isDraft && canWrite && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditDraft(entry.id)}
                                  aria-label={tCommon("edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() =>
                                    setConfirmAction({ type: "delete", entry })
                                  }
                                  aria-label={tCommon("delete")}
                                >
                                  <Trash2 className="h-4 w-4 text-red-600" />
                                </Button>
                              </>
                            )}

                            {isDraft && canApprove && (
                              <Button
                                size="sm"
                                onClick={() =>
                                  setConfirmAction({ type: "post", entry })
                                }
                              >
                                <Send className="h-3.5 w-3.5" />
                                {t("postEntry")}
                              </Button>
                            )}

                            {isPosted &&
                              canApprove &&
                              !entry.reversedByEntryId && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => {
                                    setReversalReason("");
                                    setConfirmAction({ type: "reverse", entry });
                                  }}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  {t("reverseEntry")}
                                </Button>
                              )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Details Modal */}
      {viewingDetail && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#0f2744]">
                {t("detailsTitle")} — {viewingDetail.entryNumber}
              </h3>
              <Badge variant={getStatusBadgeVariant(viewingDetail.status)}>
                {tStatuses(viewingDetail.status)}
              </Badge>
            </div>

            {viewingDetail.status !== JournalEntryStatus.DRAFT && (
              <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                {t("postedImmutable")}
              </p>
            )}

            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">{t("account")}</th>
                    <th className="py-2 pr-3">{tCommon("description")}</th>
                    <th className="py-2 pr-3 text-right">{tCommon("debit")}</th>
                    <th className="py-2 text-right">{tCommon("credit")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {viewingDetail.lines.map((line) => {
                    const acc = accountMap.get(line.accountId);
                    return (
                      <tr key={line.id}>
                        <td className="py-2.5 pr-3 font-medium">
                          {acc ? `${acc.code} — ${acc.name}` : line.accountId}
                        </td>
                        <td className="py-2.5 pr-3 text-slate-600">
                          {line.description ?? viewingDetail.description}
                        </td>
                        <td className="py-2.5 pr-3 text-right tabular-nums">
                          {line.debit}
                        </td>
                        <td className="py-2.5 text-right tabular-nums">
                          {line.credit}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex justify-end">
              <Button onClick={() => setViewingDetail(null)}>
                {tCommon("close")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={Boolean(confirmAction)}
        title={
          confirmAction?.type === "post"
            ? t("postConfirmTitle")
            : confirmAction?.type === "reverse"
            ? t("reverseConfirmTitle")
            : t("deleteConfirmTitle")
        }
        description={
          confirmAction?.type === "post"
            ? t("postConfirmDesc", {
                entryNumber: confirmAction.entry.entryNumber,
              })
            : confirmAction?.type === "reverse"
            ? t("reverseConfirmDesc", {
                entryNumber: confirmAction.entry.entryNumber,
              })
            : t("deleteConfirmDesc", {
                entryNumber: confirmAction?.entry.entryNumber ?? "",
              })
        }
        confirmLabel={tCommon("confirm")}
        cancelLabel={tCommon("cancel")}
        destructive={confirmAction?.type === "delete"}
        loading={
          submitting ||
          (confirmAction?.type === "reverse" &&
            reversalReason.trim().length < 2)
        }
        onConfirm={handleConfirmAction}
        onCancel={() => setConfirmAction(null)}
      >
        {confirmAction?.type === "reverse" && (
          <div className="space-y-1.5">
            <Label htmlFor="reversal-reason">{t("reversalReasonLabel")}</Label>
            <Input
              id="reversal-reason"
              placeholder={t("reversalReasonPlaceholder")}
              value={reversalReason}
              onChange={(e) => setReversalReason(e.target.value)}
              required
            />
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
