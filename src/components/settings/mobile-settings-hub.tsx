"use client";

import { useState } from "react";
import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import {
  Activity,
  Building2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Globe,
  HelpCircle,
  LogOut,
  Palette,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { OrganizationSettingsForm } from "@/components/organizations/organization-settings-form";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface MobileSettingsHubProps {
  user: {
    name: string | null;
    email: string;
  };
  roleLabel: string;
  planName: string;
  planCode: string;
  organization: {
    id: string;
    name: string;
    slug: string;
    currency: string;
    timezone: string;
    fiscalYearStartMonth: number;
  };
  canEditOrganization: boolean;
}

export function MobileSettingsHub({
  user,
  roleLabel,
  planName,
  planCode,
  organization,
  canEditOrganization,
}: MobileSettingsHubProps) {
  const t = useTranslations("settingsHub");
  const tNav = useTranslations("nav");
  const [orgFormExpanded, setOrgFormExpanded] = useState(false);

  const initials = (user.name ?? user.email).slice(0, 2).toUpperCase();

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
          {tNav("settings")}
        </h1>
      </div>

      {/* User Profile Card */}
      <Card>
        <CardContent className="flex items-center gap-3.5 p-4 sm:p-5">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-blue-700 text-base font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-bold text-slate-900">
              {user.name ?? user.email}
            </p>
            <p className="truncate text-xs text-slate-500">{user.email}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <Badge variant="default">
                {t("activeRole")}: {roleLabel}
              </Badge>
              <Badge variant="secondary">{organization.name}</Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Account & Workspace */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {t("profileSection")}
        </p>
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            <Link
              href="/subscription"
              className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <CreditCard className="h-4.5 w-4.5 text-blue-700" />
                {t("subscription")}
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-500">
                <Badge variant="success">
                  {planName} ({planCode})
                </Badge>
                <ChevronRight className="h-4 w-4 text-slate-400" />
              </span>
            </Link>

            <Link
              href="/accounting/journal-entries"
              className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Activity className="h-4.5 w-4.5 text-blue-700" />
                {t("activityLog")}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>

            <Link
              href="/members"
              className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Users className="h-4.5 w-4.5 text-blue-700" />
                {t("teamMembers")}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>

            <Link
              href="/organizations"
              className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Building2 className="h-4.5 w-4.5 text-blue-700" />
                {t("organizations")}
              </span>
              <ChevronRight className="h-4 w-4 text-slate-400" />
            </Link>

            <button
              type="button"
              onClick={() => setOrgFormExpanded((prev) => !prev)}
              className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
            >
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Settings className="h-4.5 w-4.5 text-blue-700" />
                {t("organizationSettings")}
              </span>
              {orgFormExpanded ? (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronRight className="h-4 w-4 text-slate-400" />
              )}
            </button>
          </div>
        </Card>
      </div>

      {orgFormExpanded && (
        <OrganizationSettingsForm
          organization={organization}
          canEdit={canEditOrganization}
        />
      )}

      {/* Preferences */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {t("preferencesSection")}
        </p>
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            <div className="flex min-h-[52px] items-center justify-between px-4 py-3">
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Globe className="h-4.5 w-4.5 text-blue-700" />
                {t("language")}
              </span>
              <LanguageSwitcher persistToAccount />
            </div>

            <div className="flex min-h-[52px] items-center justify-between px-4 py-3">
              <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
                <Palette className="h-4.5 w-4.5 text-blue-700" />
                {t("theme")}
              </span>
              <span className="text-xs font-medium text-slate-500">
                {t("themeLight")}
              </span>
            </div>
          </div>
        </Card>
      </div>

      {/* Security & Support */}
      <div className="space-y-2">
        <p className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-500">
          {t("securitySection")}
        </p>
        <Card className="overflow-hidden">
          <div className="divide-y divide-slate-100">
            <div className="flex items-start gap-3 px-4 py-3">
              <ShieldCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-emerald-600" />
              <div>
                <p className="text-sm font-medium text-slate-800">
                  {t("security")}
                </p>
                <p className="text-xs text-slate-500">{t("securityDesc")}</p>
              </div>
            </div>

            <div className="flex items-start gap-3 px-4 py-3">
              <HelpCircle className="mt-0.5 h-4.5 w-4.5 shrink-0 text-blue-700" />
              <div>
                <p className="text-sm font-medium text-slate-800">{t("help")}</p>
                <p className="text-xs text-slate-500">{t("helpDesc")}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex min-h-[52px] w-full items-center gap-3 px-4 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
            >
              <LogOut className="h-4.5 w-4.5" />
              {t("logout")}
            </button>
          </div>
        </Card>
      </div>
    </div>
  );
}
