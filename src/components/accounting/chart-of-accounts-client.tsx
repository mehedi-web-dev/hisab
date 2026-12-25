"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Eye, Pencil, Plus, Search } from "lucide-react";
import { AccountType } from "@/lib/accounting/constants";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface AccountItem {
  id: string;
  organizationId: string;
  code: string;
  name: string;
  type: AccountType;
  category: string;
  subcategory: string | null;
  parentAccountId: string | null;
  currency: string;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
}

interface ChartOfAccountsClientProps {
  organizationId: string;
  organizationName: string;
  defaultCurrency: string;
  canWrite: boolean;
  initialAccounts: AccountItem[];
}

const PAGE_SIZE = 15;

export function ChartOfAccountsClient({
  organizationId,
  organizationName,
  defaultCurrency,
  canWrite,
  initialAccounts,
}: ChartOfAccountsClientProps) {
  const t = useTranslations("accounting.accounts");
  const tTypes = useTranslations("accounting.accountTypes");
  const tCommon = useTranslations("accounting.common");
  const tRootCommon = useTranslations("common");

  const [accounts, setAccounts] = useState<AccountItem[]>(initialAccounts);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);

  const [showForm, setShowForm] = useState(false);
  const [editingAccount, setEditingAccount] = useState<AccountItem | null>(null);
  const [viewingAccount, setViewingAccount] = useState<AccountItem | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [type, setType] = useState<AccountType>(AccountType.ASSET);
  const [category, setCategory] = useState("CURRENT_ASSET");
  const [subcategory, setSubcategory] = useState("");
  const [parentAccountId, setParentAccountId] = useState("");
  const [description, setDescription] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const accountMap = useMemo(
    () => new Map(accounts.map((a) => [a.id, a])),
    [accounts]
  );

  const filteredAccounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return accounts.filter((acc) => {
      if (typeFilter !== "ALL" && acc.type !== typeFilter) return false;
      if (statusFilter === "ACTIVE" && !acc.isActive) return false;
      if (statusFilter === "INACTIVE" && acc.isActive) return false;
      if (
        q &&
        !acc.code.toLowerCase().includes(q) &&
        !acc.name.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [accounts, search, typeFilter, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredAccounts.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pagedAccounts = filteredAccounts.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  async function refreshAccounts() {
    const res = await fetch(`/api/organizations/${organizationId}/accounts`);
    if (res.ok) {
      const data = await res.json();
      setAccounts(data.accounts ?? []);
    }
  }

  function openCreateForm() {
    setEditingAccount(null);
    setCode("");
    setName("");
    setType(AccountType.ASSET);
    setCategory("CURRENT_ASSET");
    setSubcategory("");
    setParentAccountId("");
    setDescription("");
    setError(null);
    setShowForm(true);
  }

  function openEditForm(acc: AccountItem) {
    setEditingAccount(acc);
    setCode(acc.code);
    setName(acc.name);
    setType(acc.type);
    setCategory(acc.category);
    setSubcategory(acc.subcategory ?? "");
    setParentAccountId(acc.parentAccountId ?? "");
    setDescription(acc.description ?? "");
    setError(null);
    setShowForm(true);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const isEdit = Boolean(editingAccount);
      const url = isEdit
        ? `/api/organizations/${organizationId}/accounts/${editingAccount!.id}`
        : `/api/organizations/${organizationId}/accounts`;

      const payload = isEdit
        ? {
            name,
            category,
            subcategory: subcategory.trim() || null,
            parentAccountId: parentAccountId || null,
            description: description.trim() || null,
          }
        : {
            code,
            name,
            type,
            category,
            subcategory: subcategory.trim() || null,
            parentAccountId: parentAccountId || null,
            currency: defaultCurrency,
            description: description.trim() || null,
          };

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data?.error?.message ?? tRootCommon("errorGeneric"));
        return;
      }

      await refreshAccounts();
      setShowForm(false);
      setFeedback(isEdit ? t("updatedSuccess") : t("createdSuccess"));
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleActive(acc: AccountItem) {
    if (!canWrite) return;
    setError(null);
    setFeedback(null);

    const res = await fetch(
      `/api/organizations/${organizationId}/accounts/${acc.id}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive: !acc.isActive }),
      }
    );

    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? tRootCommon("errorGeneric"));
      return;
    }

    await refreshAccounts();
    setFeedback(t("updatedSuccess"));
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

      {/* Create / Edit Account Form */}
      {showForm && canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingAccount ? t("editTitle") : t("createTitle")}
            </CardTitle>
            {editingAccount?.isSystem && (
              <p className="text-xs text-amber-700">
                {t("systemRestrictedHint")}
              </p>
            )}
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-code">{t("codeLabel")}</Label>
                  <Input
                    id="acc-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    disabled={Boolean(editingAccount)}
                    required
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="acc-name">{t("nameLabel")}</Label>
                  <Input
                    id="acc-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-type">{t("typeLabel")}</Label>
                  <select
                    id="acc-type"
                    value={type}
                    onChange={(e) => setType(e.target.value as AccountType)}
                    disabled={Boolean(editingAccount)}
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    {Object.values(AccountType).map((val) => (
                      <option key={val} value={val}>
                        {tTypes(val)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="acc-category">{t("categoryLabel")}</Label>
                  <Input
                    id="acc-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="acc-subcategory">
                    {t("subcategoryLabel")}
                  </Label>
                  <Input
                    id="acc-subcategory"
                    value={subcategory}
                    onChange={(e) => setSubcategory(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="acc-parent">{t("parentLabel")}</Label>
                  <select
                    id="acc-parent"
                    value={parentAccountId}
                    onChange={(e) => setParentAccountId(e.target.value)}
                    className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
                  >
                    <option value="">{t("noParent")}</option>
                    {accounts
                      .filter((a) => a.id !== editingAccount?.id)
                      .map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="acc-desc">{t("descriptionLabel")}</Label>
                  <Input
                    id="acc-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowForm(false)}
                >
                  {tCommon("cancel")}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? tRootCommon("saving") : tRootCommon("save")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search & Filters */}
      <Card>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-4">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              className="pl-9"
              placeholder={t("searchPlaceholder")}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <select
            aria-label={t("filterType")}
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="ALL">
              {t("filterType")}: {tCommon("all")}
            </option>
            {Object.values(AccountType).map((val) => (
              <option key={val} value={val}>
                {tTypes(val)}
              </option>
            ))}
          </select>

          <select
            aria-label={t("filterStatus")}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
          >
            <option value="ALL">
              {t("filterStatus")}: {tCommon("all")}
            </option>
            <option value="ACTIVE">{tCommon("active")}</option>
            <option value="INACTIVE">{tCommon("inactive")}</option>
          </select>
        </CardContent>
      </Card>

      {/* Accounts Table */}
      <Card>
        <CardContent className="p-0">
          {pagedAccounts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t("emptyTitle")}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">{t("codeLabel")}</th>
                    <th className="px-4 py-3">{t("nameLabel")}</th>
                    <th className="px-4 py-3">{t("typeLabel")}</th>
                    <th className="px-4 py-3">{t("categoryLabel")}</th>
                    <th className="px-4 py-3">{tCommon("status")}</th>
                    <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pagedAccounts.map((acc) => {
                    const parent = acc.parentAccountId
                      ? accountMap.get(acc.parentAccountId)
                      : null;
                    return (
                      <tr key={acc.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                          {acc.code}
                        </td>
                        <td className="px-4 py-3">
                          <div className={parent ? "pl-4 border-l-2 border-slate-200" : ""}>
                            <span className="font-medium text-slate-900">
                              {acc.name}
                            </span>
                            {parent && (
                              <p className="text-xs text-slate-400">
                                ↳ {parent.code} {parent.name}
                              </p>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant="outline">{tTypes(acc.type)}</Badge>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-600">
                          {acc.category}
                          {acc.subcategory ? ` / ${acc.subcategory}` : ""}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-1.5">
                            <Badge variant={acc.isActive ? "success" : "muted"}>
                              {acc.isActive
                                ? tCommon("active")
                                : tCommon("inactive")}
                            </Badge>
                            {acc.isSystem && (
                              <Badge variant="secondary">
                                {t("systemAccountBadge")}
                              </Badge>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setViewingAccount(acc)}
                              aria-label={tCommon("view")}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            {canWrite && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openEditForm(acc)}
                                  aria-label={tCommon("edit")}
                                >
                                  <Pencil className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleToggleActive(acc)}
                                >
                                  {acc.isActive
                                    ? t("deactivate")
                                    : t("activate")}
                                </Button>
                              </>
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

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                {tCommon("pageOf", { page: currentPage, total: totalPages })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {tCommon("previous")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  {tCommon("next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Account Details Modal */}
      {viewingAccount && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-[#0f2744]">
              {t("detailsTitle")}
            </h3>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("codeLabel")}</dt>
                <dd className="font-mono font-medium">{viewingAccount.code}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("nameLabel")}</dt>
                <dd className="font-medium">{viewingAccount.name}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("typeLabel")}</dt>
                <dd>{tTypes(viewingAccount.type)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("categoryLabel")}</dt>
                <dd>{viewingAccount.category}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{tCommon("currency")}</dt>
                <dd>{viewingAccount.currency}</dd>
              </div>
              {viewingAccount.description && (
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">{t("descriptionLabel")}</dt>
                  <dd className="mt-1 text-slate-700">
                    {viewingAccount.description}
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex justify-end">
              <Button onClick={() => setViewingAccount(null)}>
                {tCommon("close")}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
