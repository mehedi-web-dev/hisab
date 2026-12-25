"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface OrganizationSettingsFormProps {
  organization: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    timezone: string;
    fiscalYearStartMonth: number;
  };
  canEdit: boolean;
}

export function OrganizationSettingsForm({
  organization,
  canEdit,
}: OrganizationSettingsFormProps) {
  const t = useTranslations("organizations");
  const tCommon = useTranslations("common");
  const router = useRouter();

  const [name, setName] = useState(organization.name);
  const [currency, setCurrency] = useState(organization.currency);
  const [timezone, setTimezone] = useState(organization.timezone);
  const [fiscalMonth, setFiscalMonth] = useState(
    String(organization.fiscalYearStartMonth)
  );
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canEdit) return;

    setSaving(true);
    setFeedback(null);
    setError(null);

    try {
      const response = await fetch(`/api/organizations/${organization.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          currency,
          timezone,
          fiscalYearStartMonth: Number(fiscalMonth),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        setError(data?.error?.message ?? tCommon("errorGeneric"));
        return;
      }

      setFeedback(t("settingsSaved"));
      router.refresh();
    } catch {
      setError(tCommon("errorGeneric"));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="max-w-2xl">
      <CardHeader>
        <CardTitle>{t("settingsTitle")}</CardTitle>
      </CardHeader>
      <CardContent>
        {!canEdit && (
          <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
            {t("noPermission")}
          </div>
        )}

        {feedback && (
          <div className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
            {feedback}
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="settings-name">{t("nameLabel")}</Label>
            <Input
              id="settings-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="settings-currency">{t("currencyLabel")}</Label>
              <Input
                id="settings-currency"
                maxLength={3}
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase())}
                disabled={!canEdit}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="settings-fiscal">{t("fiscalMonthLabel")}</Label>
              <Input
                id="settings-fiscal"
                type="number"
                min={1}
                max={12}
                value={fiscalMonth}
                onChange={(e) => setFiscalMonth(e.target.value)}
                disabled={!canEdit}
                required
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="settings-timezone">{t("timezoneLabel")}</Label>
            <Input
              id="settings-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              disabled={!canEdit}
              required
            />
          </div>

          {canEdit && (
            <Button type="submit" disabled={saving}>
              {saving ? tCommon("saving") : tCommon("save")}
            </Button>
          )}
        </form>
      </CardContent>
    </Card>
  );
}
