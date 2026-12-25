"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Building2, CheckCircle2, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export interface OrganizationListItem {
  id: string;
  name: string;
  slug: string;
  currency: string;
  role: string;
  planName: string;
}

interface OrganizationsManagerProps {
  organizations: OrganizationListItem[];
  activeOrganizationId: string;
}

export function OrganizationsManager({
  organizations,
  activeOrganizationId,
}: OrganizationsManagerProps) {
  const t = useTranslations("organizations");
  const tRoles = useTranslations("roles");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [currency, setCurrency] = useState("BDT");
  const [submitting, setSubmitting] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setFeedback(null);
    setSubmitting(true);

    try {
      const response = await fetch("/api/organizations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          slug: slug.trim() || undefined,
          currency,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? tCommon("errorGeneric"));
        return;
      }

      setName("");
      setSlug("");
      router.refresh();
    } catch {
      setError(tCommon("errorGeneric"));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSwitch(organizationId: string, orgName: string) {
    setError(null);
    setFeedback(null);
    setSwitchingId(organizationId);
    try {
      const response = await fetch("/api/organizations/switch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ organizationId }),
      });

      if (!response.ok) {
        const data = await response.json();
        setError(data?.error?.message ?? tCommon("errorGeneric"));
        return;
      }

      setFeedback(t("switchedSuccess", { name: orgName }));
      router.refresh();
    } finally {
      setSwitchingId(null);
    }
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">{t("subtitle")}</p>
      </div>

      {feedback && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          {feedback}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {organizations.map((org) => {
            const isCurrent = org.id === activeOrganizationId;
            return (
              <Card
                key={org.id}
                className={isCurrent ? "border-[#0f2744] ring-1 ring-[#0f2744]/20" : ""}
              >
                <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-[#0f2744]">
                      <Building2 className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-semibold text-slate-900">
                          {org.name}
                        </h3>
                        {isCurrent && (
                          <Badge variant="default">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            {t("currentWorkspace")}
                          </Badge>
                        )}
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {org.slug} · {org.currency} · {org.planName} ·{" "}
                        {tRoles(
                          org.role as
                            | "OWNER"
                            | "ADMIN"
                            | "ACCOUNTANT"
                            | "STAFF"
                            | "VIEWER"
                        )}
                      </p>
                    </div>
                  </div>

                  {!isCurrent && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={switchingId === org.id}
                      onClick={() => handleSwitch(org.id, org.name)}
                    >
                      {t("switchAction")}
                    </Button>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#0f2744]" />
              {t("createTitle")}
            </CardTitle>
            <CardDescription>{t("createSubtitle")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="org-name">{t("nameLabel")}</Label>
                <Input
                  id="org-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-slug">{t("slugLabel")}</Label>
                <Input
                  id="org-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                />
                <p className="text-xs text-slate-400">{t("slugHint")}</p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="org-currency">{t("currencyLabel")}</Label>
                <Input
                  id="org-currency"
                  maxLength={3}
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                  required
                />
              </div>

              <Button type="submit" className="w-full" disabled={submitting}>
                {submitting ? tCommon("creating") : tCommon("create")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
