"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  Eye,
  FileText,
  MoreVertical,
  Pencil,
  Plus,
  Search,
  User,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";

export type PartyType = "CUSTOMER" | "VENDOR";

export interface PartyItem {
  id: string;
  code: string;
  name: string;
  email: string | null;
  phone: string | null;
  alternatePhone: string | null;
  companyName: string | null;
  billingAddress: string | null;
  shippingAddress: string | null;
  taxId: string | null;
  contactPerson: string | null;
  openingBalance: string;
  openingBalancePosted: boolean;
  outstandingBalance: string;
  currency: string;
  creditLimit: string;
  paymentTerms: string | null;
  notes: string | null;
  isActive: boolean;
}

export interface PartyPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface PartyManagerClientProps {
  partyType: PartyType;
  organizationId: string;
  organizationName: string;
  defaultCurrency: string;
  canWrite: boolean;
  summaryTotals?: {
    receivable: string;
    payable: string;
    totalContacts: number;
  };
  initialItems: PartyItem[];
  initialPagination: PartyPagination;
}

function normalizePartyRecord(raw: Record<string, unknown>, partyType: PartyType): PartyItem {
  return {
    id: String(raw.id),
    code: String(partyType === "CUSTOMER" ? raw.customerCode : raw.vendorCode),
    name: String(raw.name),
    email: (raw.email as string | null) ?? null,
    phone: (raw.phone as string | null) ?? null,
    alternatePhone: (raw.alternatePhone as string | null) ?? null,
    companyName: (raw.companyName as string | null) ?? null,
    billingAddress: (raw.billingAddress as string | null) ?? null,
    shippingAddress: (raw.shippingAddress as string | null) ?? null,
    taxId: (raw.taxId as string | null) ?? null,
    contactPerson: (raw.contactPerson as string | null) ?? null,
    openingBalance: String(raw.openingBalance ?? "0.00"),
    openingBalancePosted: Boolean(raw.openingBalancePosted),
    outstandingBalance: String(raw.outstandingBalance ?? "0.00"),
    currency: String(raw.currency ?? "BDT"),
    creditLimit: String(raw.creditLimit ?? "0.00"),
    paymentTerms: (raw.paymentTerms as string | null) ?? null,
    notes: (raw.notes as string | null) ?? null,
    isActive: Boolean(raw.isActive),
  };
}

export function PartyManagerClient({
  partyType,
  organizationId,
  defaultCurrency,
  canWrite,
  summaryTotals,
  initialItems,
  initialPagination,
}: PartyManagerClientProps) {
  const t = useTranslations("parties");
  const tHome = useTranslations("home");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("accounting.common");
  const tRootCommon = useTranslations("common");
  const locale = useLocale();
  const router = useRouter();
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const isCustomer = partyType === "CUSTOMER";
  const endpointBase = isCustomer
    ? `/api/organizations/${organizationId}/customers`
    : `/api/organizations/${organizationId}/vendors`;
  const listKey = isCustomer ? "customers" : "vendors";
  const singleKey = isCustomer ? "customer" : "vendor";
  const statementBasePath = isCustomer
    ? "/contacts/customers"
    : "/contacts/vendors";

  const [items, setItems] = useState<PartyItem[]>(initialItems);
  const [pagination, setPagination] =
    useState<PartyPagination>(initialPagination);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<PartyItem | null>(null);
  const [viewingItem, setViewingItem] = useState<PartyItem | null>(null);
  const [confirmOpeningOpen, setConfirmOpeningOpen] = useState(false);

  // Form fields
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [alternatePhone, setAlternatePhone] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [taxId, setTaxId] = useState("");
  const [billingAddress, setBillingAddress] = useState("");
  const [shippingAddress, setShippingAddress] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency);
  const [creditLimit, setCreditLimit] = useState("0.00");
  const [paymentTerms, setPaymentTerms] = useState("");
  const [notes, setNotes] = useState("");
  const [openingBalance, setOpeningBalance] = useState("0.00");
  const [openingBalanceDate, setOpeningBalanceDate] = useState(
    new Date().toISOString().slice(0, 10)
  );

  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchList = useCallback(
    async (nextPage: number, nextSearch: string, nextStatus: string) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          page: String(nextPage),
          limit: "15",
        });
        if (nextSearch.trim()) params.set("search", nextSearch.trim());
        if (nextStatus === "ACTIVE") params.set("isActive", "true");
        if (nextStatus === "INACTIVE") params.set("isActive", "false");

        const res = await fetch(`${endpointBase}?${params.toString()}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error?.message ?? tRootCommon("errorGeneric"));
          return;
        }
        const rawList = (data[listKey] ?? []) as Array<Record<string, unknown>>;
        setItems(rawList.map((r) => normalizePartyRecord(r, partyType)));
        if (data.pagination) {
          setPagination(data.pagination);
        }
      } catch {
        setError(tRootCommon("errorGeneric"));
      } finally {
        setLoading(false);
      }
    },
    [endpointBase, listKey, partyType, tRootCommon]
  );

  useEffect(() => {
    const handle = setTimeout(() => {
      void fetchList(page, search, statusFilter);
    }, 200);
    return () => clearTimeout(handle);
  }, [page, search, statusFilter, fetchList]);

  function openCreateForm() {
    setEditingItem(null);
    setCode("");
    setName("");
    setCompanyName("");
    setEmail("");
    setPhone("");
    setAlternatePhone("");
    setContactPerson("");
    setTaxId("");
    setBillingAddress("");
    setShippingAddress("");
    setCurrency(defaultCurrency);
    setCreditLimit("0.00");
    setPaymentTerms("");
    setNotes("");
    setOpeningBalance("0.00");
    setOpeningBalanceDate(new Date().toISOString().slice(0, 10));
    setError(null);
    setShowForm(true);
  }

  function openEditForm(item: PartyItem) {
    setEditingItem(item);
    setCode(item.code);
    setName(item.name);
    setCompanyName(item.companyName ?? "");
    setEmail(item.email ?? "");
    setPhone(item.phone ?? "");
    setAlternatePhone(item.alternatePhone ?? "");
    setContactPerson(item.contactPerson ?? "");
    setTaxId(item.taxId ?? "");
    setBillingAddress(item.billingAddress ?? "");
    setShippingAddress(item.shippingAddress ?? "");
    setCurrency(item.currency);
    setCreditLimit(item.creditLimit);
    setPaymentTerms(item.paymentTerms ?? "");
    setNotes(item.notes ?? "");
    setOpeningBalance(item.openingBalance);
    setError(null);
    setShowForm(true);
  }

  async function executeSave() {
    if (!canWrite) return;
    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const isEdit = Boolean(editingItem);
      const url = isEdit ? `${endpointBase}/${editingItem!.id}` : endpointBase;

      const commonFields = {
        name,
        companyName: companyName.trim() || null,
        email: email.trim() || null,
        phone: phone.trim() || null,
        alternatePhone: alternatePhone.trim() || null,
        contactPerson: contactPerson.trim() || null,
        taxId: taxId.trim() || null,
        billingAddress: billingAddress.trim() || null,
        shippingAddress: shippingAddress.trim() || null,
        creditLimit: creditLimit || "0.00",
        paymentTerms: paymentTerms.trim() || null,
        notes: notes.trim() || null,
      };

      const payload = isEdit
        ? commonFields
        : {
            ...(isCustomer ? { customerCode: code } : { vendorCode: code }),
            ...commonFields,
            currency,
            openingBalance: openingBalance || "0.00",
            ...(Number(openingBalance) > 0 ? { openingBalanceDate } : {}),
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

      setConfirmOpeningOpen(false);
      setShowForm(false);
      setFeedback(isEdit ? t("updatedSuccess") : t("createdSuccess"));
      await fetchList(page, search, statusFilter);
      router.refresh();
    } catch {
      setError(tRootCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canWrite) return;

    if (!editingItem && Number(openingBalance) > 0) {
      setConfirmOpeningOpen(true);
      return;
    }

    void executeSave();
  }

  async function handleToggleActive(item: PartyItem) {
    if (!canWrite) return;
    setError(null);
    setFeedback(null);

    const res = await fetch(`${endpointBase}/${item.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !item.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error?.message ?? tRootCommon("errorGeneric"));
      return;
    }
    if (data[singleKey]) {
      setFeedback(t("updatedSuccess"));
      await fetchList(page, search, statusFilter);
    }
  }

  return (
    <div className="space-y-4">
      {/* Reference Screenshot 3: 3-Column Receivable / Payable / Total Summary Card */}
      {summaryTotals && (
        <div className="grid grid-cols-3 overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xs">
          <div className="flex flex-col items-center justify-center px-2 py-3.5 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-red-500">
              <ArrowDown className="h-3.5 w-3.5" />
              {tHome("receivableLabel")}
            </span>
            <span className="mt-1 text-base font-bold tabular-nums text-red-500 sm:text-lg">
              {formatLocaleAmount(summaryTotals.receivable, locale)}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center border-x border-slate-100 px-2 py-3.5 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600">
              <ArrowUp className="h-3.5 w-3.5" />
              {tHome("payableLabel")}
            </span>
            <span className="mt-1 text-base font-bold tabular-nums text-emerald-600 sm:text-lg">
              {formatLocaleAmount(summaryTotals.payable, locale)}
            </span>
          </div>

          <div className="flex flex-col items-center justify-center bg-[#ebf2fe] px-2 py-3.5 text-center">
            <span className="inline-flex items-center gap-1 text-xs font-medium text-[#1a73e8]">
              <User className="h-3.5 w-3.5" />
              {tHome("totalContactsLabel")}
            </span>
            <span className="mt-1 text-base font-bold tabular-nums text-[#1a73e8] sm:text-lg">
              {summaryTotals.totalContacts}
            </span>
          </div>
        </div>
      )}

      {/* Customers / Vendors Switcher */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div className="grid w-full grid-cols-2 rounded-2xl border border-slate-100 bg-white p-1 shadow-2xs sm:max-w-xs">
          <Link
            href="/contacts/customers"
            className={`flex min-h-[36px] items-center justify-center rounded-xl text-xs font-semibold transition-colors ${
              isCustomer
                ? "bg-[#1a73e8] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tNav("customers")}
          </Link>
          <Link
            href="/contacts/vendors"
            className={`flex min-h-[36px] items-center justify-center rounded-xl text-xs font-semibold transition-colors ${
              !isCustomer
                ? "bg-[#1a73e8] text-white"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {tNav("vendors")}
          </Link>
        </div>

        <div className="hidden sm:block">
          {canWrite && (
            <Button
              onClick={openCreateForm}
              className="bg-[#1a73e8] hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" />
              {isCustomer ? t("createCustomer") : t("createVendor")}
            </Button>
          )}
        </div>
      </div>

      {/* Reference-style Pill Search & Status Filter */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 rounded-full border border-slate-100 bg-white shadow-2xs">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            className="h-11 w-full rounded-full bg-transparent pr-4 pl-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
            placeholder={tHome("searchContactsPlaceholder")}
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
          />
        </div>

        <div className="relative flex h-11 shrink-0 items-center rounded-full border border-slate-100 bg-white shadow-2xs">
          <select
            aria-label={tCommon("status")}
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="h-full appearance-none bg-transparent pr-8 pl-3.5 text-xs font-medium text-slate-700 focus:outline-none"
          >
            <option value="ALL">{t("allStatuses")}</option>
            <option value="ACTIVE">{t("active")}</option>
            <option value="INACTIVE">{t("inactive")}</option>
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 h-3.5 w-3.5 text-slate-400" />
        </div>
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

      {/* Create / Edit Form */}
      {showForm && canWrite && (
        <Card>
          <CardHeader>
            <CardTitle>
              {editingItem
                ? isCustomer
                  ? t("editCustomer")
                  : t("editVendor")
                : isCustomer
                ? t("createCustomer")
                : t("createVendor")}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="party-code">
                    {isCustomer ? t("customerCode") : t("vendorCode")}
                  </Label>
                  <Input
                    id="party-code"
                    value={code}
                    onChange={(e) => setCode(e.target.value.toUpperCase())}
                    disabled={Boolean(editingItem)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-name">{t("name")}</Label>
                  <Input
                    id="party-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-company">{t("companyName")}</Label>
                  <Input
                    id="party-company"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="party-email">{t("email")}</Label>
                  <Input
                    id="party-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-phone">{t("phone")}</Label>
                  <Input
                    id="party-phone"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-alt-phone">{t("alternatePhone")}</Label>
                  <Input
                    id="party-alt-phone"
                    value={alternatePhone}
                    onChange={(e) => setAlternatePhone(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-contact">{t("contactPerson")}</Label>
                  <Input
                    id="party-contact"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-1.5">
                  <Label htmlFor="party-tax">{t("taxId")}</Label>
                  <Input
                    id="party-tax"
                    value={taxId}
                    onChange={(e) => setTaxId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-billing">{t("billingAddress")}</Label>
                  <Input
                    id="party-billing"
                    value={billingAddress}
                    onChange={(e) => setBillingAddress(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-shipping">{t("shippingAddress")}</Label>
                  <Input
                    id="party-shipping"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-4">
                <div className="space-y-1.5">
                  <Label htmlFor="party-currency">{t("currency")}</Label>
                  <Input
                    id="party-currency"
                    maxLength={3}
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                    disabled={Boolean(editingItem)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-credit">{t("creditLimit")}</Label>
                  <Input
                    id="party-credit"
                    type="number"
                    step="0.01"
                    min="0"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-terms">{t("paymentTerms")}</Label>
                  <Input
                    id="party-terms"
                    value={paymentTerms}
                    onChange={(e) => setPaymentTerms(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="party-notes">{t("notes")}</Label>
                  <Input
                    id="party-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>

              {!editingItem && (
                <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                  <p className="text-xs font-medium text-amber-900">
                    {t("openingBalanceWarning")}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="party-ob">{t("openingBalance")}</Label>
                      <Input
                        id="party-ob"
                        type="number"
                        step="0.01"
                        min="0"
                        value={openingBalance}
                        onChange={(e) => setOpeningBalance(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="party-ob-date">
                        {t("openingBalanceDate")}
                      </Label>
                      <Input
                        id="party-ob-date"
                        type="date"
                        value={openingBalanceDate}
                        onChange={(e) => setOpeningBalanceDate(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
              )}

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

      {/* Table */}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="p-6 space-y-3">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </div>
          ) : items.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {t("noRecords")}
            </div>
          ) : (
            <>
              {/* Mobile Contact Cards (Screenshot 3 style) */}
              <div className="space-y-2.5 p-2 md:hidden">
                {items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-[#f2ebeb] bg-[#faf7f7] p-3.5"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#ebf2fe] text-[#1a73e8]">
                          <User className="h-5 w-5" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-slate-900">
                            {item.name}
                          </p>
                          <p className="truncate text-xs text-slate-500">
                            {item.phone ?? item.email ?? item.code}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <span className="text-sm font-bold tabular-nums text-red-500">
                          {formatLocaleAmount(item.outstandingBalance, locale)}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenuId((prev) =>
                              prev === item.id ? null : item.id
                            )
                          }
                          aria-label={tCommon("actions")}
                          className="rounded-full p-1 text-slate-400 hover:bg-white hover:text-slate-700"
                        >
                          <MoreVertical className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {openMenuId === item.id && (
                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-2.5">
                        <Link
                          href={`${statementBasePath}/${item.id}/statement`}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          {t("viewStatement")}
                        </Link>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setViewingItem(item)}
                          aria-label={t("viewDetails")}
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                        {canWrite && (
                          <>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => openEditForm(item)}
                              aria-label={tCommon("edit")}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => handleToggleActive(item)}
                            >
                              {item.isActive ? t("deactivate") : t("activate")}
                            </Button>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">
                      {isCustomer ? t("customerCode") : t("vendorCode")}
                    </th>
                    <th className="px-4 py-3">{t("name")}</th>
                    <th className="px-4 py-3">{t("email")} / {t("phone")}</th>
                    <th className="px-4 py-3 text-right">
                      {isCustomer
                        ? t("outstandingReceivable")
                        : t("outstandingPayable")}
                    </th>
                    <th className="px-4 py-3">{tCommon("status")}</th>
                    <th className="px-4 py-3 text-right">{tCommon("actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {items.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-mono text-xs font-semibold text-[#0f2744]">
                        {item.code}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-900">{item.name}</p>
                        {item.companyName && (
                          <p className="text-xs text-slate-400">
                            {item.companyName}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        <p>{item.email ?? "—"}</p>
                        <p className="text-slate-400">{item.phone ?? "—"}</p>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                        {item.currency}{" "}
                        {formatLocaleAmount(item.outstandingBalance, locale)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge variant={item.isActive ? "success" : "muted"}>
                          {item.isActive ? t("active") : t("inactive")}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Link
                            href={`${statementBasePath}/${item.id}/statement`}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {t("viewStatement")}
                          </Link>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setViewingItem(item)}
                            aria-label={t("viewDetails")}
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          {canWrite && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openEditForm(item)}
                                aria-label={tCommon("edit")}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleToggleActive(item)}
                              >
                                {item.isActive
                                  ? t("deactivate")
                                  : t("activate")}
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
              <span>
                {tCommon("pageOf", {
                  page: pagination.page,
                  total: pagination.totalPages,
                })}
              </span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  {tCommon("previous")}
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                >
                  {tCommon("next")}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Details Modal */}
      {viewingItem && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-[#0f2744]">
              {isCustomer ? t("customerDetails") : t("vendorDetails")}
            </h3>
            <dl className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-slate-500">
                  {isCustomer ? t("customerCode") : t("vendorCode")}
                </dt>
                <dd className="font-mono font-medium">{viewingItem.code}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("name")}</dt>
                <dd className="font-medium">{viewingItem.name}</dd>
              </div>
              {viewingItem.companyName && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">{t("companyName")}</dt>
                  <dd>{viewingItem.companyName}</dd>
                </div>
              )}
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("openingBalance")}</dt>
                <dd className="tabular-nums">
                  {viewingItem.currency}{" "}
                  {formatLocaleAmount(viewingItem.openingBalance, locale)}
                  {viewingItem.openingBalancePosted && (
                    <span className="ml-2 text-xs text-emerald-700">
                      ({t("openingBalancePosted")})
                    </span>
                  )}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">
                  {isCustomer
                    ? t("outstandingReceivable")
                    : t("outstandingPayable")}
                </dt>
                <dd className="font-semibold tabular-nums">
                  {viewingItem.currency}{" "}
                  {formatLocaleAmount(viewingItem.outstandingBalance, locale)}
                </dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-slate-500">{t("creditLimit")}</dt>
                <dd className="tabular-nums">
                  {viewingItem.currency}{" "}
                  {formatLocaleAmount(viewingItem.creditLimit, locale)}
                </dd>
              </div>
              {viewingItem.taxId && (
                <div className="flex justify-between">
                  <dt className="text-slate-500">{t("taxId")}</dt>
                  <dd>{viewingItem.taxId}</dd>
                </div>
              )}
              {viewingItem.billingAddress && (
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">{t("billingAddress")}</dt>
                  <dd className="mt-0.5 text-slate-700">
                    {viewingItem.billingAddress}
                  </dd>
                </div>
              )}
              {viewingItem.shippingAddress && (
                <div>
                  <dt className="text-slate-500">{t("shippingAddress")}</dt>
                  <dd className="mt-0.5 text-slate-700">
                    {viewingItem.shippingAddress}
                  </dd>
                </div>
              )}
              {viewingItem.notes && (
                <div className="pt-2 border-t border-slate-100">
                  <dt className="text-slate-500">{t("notes")}</dt>
                  <dd className="mt-0.5 text-slate-700">{viewingItem.notes}</dd>
                </div>
              )}
            </dl>
            <div className="mt-6 flex justify-end">
              <Button onClick={() => setViewingItem(null)}>
                {tCommon("close")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Opening Balance Confirmation */}
      <ConfirmDialog
        open={confirmOpeningOpen}
        title={t("openingBalanceConfirmTitle")}
        description={t("openingBalanceConfirmDesc", {
          name: name || code,
          currency,
          amount: openingBalance,
        })}
        confirmLabel={tCommon("confirm")}
        cancelLabel={tCommon("cancel")}
        loading={submitting}
        onConfirm={() => void executeSave()}
        onCancel={() => setConfirmOpeningOpen(false)}
      />

      {canWrite && (
        <button
          type="button"
          onClick={openCreateForm}
          aria-label={isCustomer ? t("createCustomer") : t("createVendor")}
          className="fixed right-4 bottom-5 z-30 flex h-14 w-14 items-center justify-center rounded-full bg-[#1a73e8] text-white shadow-lg transition-transform hover:bg-blue-700 active:scale-95 sm:hidden print:hidden"
        >
          <Plus className="h-6 w-6" />
        </button>
      )}
    </div>
  );
}
