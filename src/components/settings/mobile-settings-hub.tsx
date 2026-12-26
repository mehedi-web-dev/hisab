"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { useTranslations } from "next-intl";
import {
  Activity,
  ArrowLeft,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crown,
  ExternalLink,
  Globe,
  Headphones,
  IdCard,
  LayoutGrid,
  LogOut,
  Moon,
  Settings,
  ShieldCheck,
  Users,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import { OrganizationSettingsForm } from "@/components/organizations/organization-settings-form";

interface MobileSettingsHubProps {
  user: {
    id: string;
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
  planCode,
  organization,
  canEditOrganization,
}: MobileSettingsHubProps) {
  const t = useTranslations("settingsHub");
  const tNav = useTranslations("nav");
  const router = useRouter();
  const [orgFormExpanded, setOrgFormExpanded] = useState(false);
  const [securityExpanded, setSecurityExpanded] = useState(false);
  const [supportExpanded, setSupportExpanded] = useState(false);
  const [copied, setCopied] = useState(false);

  const initials = (user.name ?? user.email).slice(0, 2).toUpperCase();
  const shortUserId = user.id.replace(/-/g, "").slice(0, 8).toUpperCase();

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(user.id);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-3.5">
      {/* Reference Screenshot 1: Flat Settings Header (← Settings 🌙) */}
      <div className="flex h-12 items-center justify-between lg:hidden">
        <button
          type="button"
          onClick={() => router.back()}
          aria-label="Back"
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-800 hover:bg-white"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <h1 className="text-lg font-semibold text-slate-900">
          {tNav("settings")}
        </h1>
        <span
          aria-label={t("themeLight")}
          title={t("themeLight")}
          className="flex h-9 w-9 items-center justify-center rounded-full text-slate-800"
        >
          <Moon className="h-5 w-5 fill-slate-800 text-slate-800" />
        </span>
      </div>

      {/* Desktop Title */}
      <h1 className="hidden text-2xl font-bold tracking-tight text-slate-900 lg:block">
        {tNav("settings")}
      </h1>

      {/* Group 1: Profile, User ID, Premium, Activities */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white divide-y divide-slate-100 shadow-2xs">
        <div className="flex min-h-[54px] items-center justify-between px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-bold text-white">
              {initials}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-slate-900">
                {user.name ?? user.email}
              </p>
              <p className="truncate text-[11px] text-slate-500">
                {organization.name} · {roleLabel}
              </p>
            </div>
          </div>
          <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
        </div>

        <div className="flex min-h-[52px] items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3 text-sm text-slate-800">
            <IdCard className="h-5 w-5 shrink-0 text-[#1a73e8]" />
            <span>
              {t("userIdLabel")}{" "}
              <strong className="font-semibold tracking-wide text-slate-900">
                {shortUserId}
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => void handleCopyId()}
            aria-label="Copy User ID"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
          >
            {copied ? (
              <>
                <Check className="h-4 w-4 text-emerald-600" />
                <span className="text-emerald-600">{t("copied")}</span>
              </>
            ) : (
              <Copy className="h-4 w-4" />
            )}
          </button>
        </div>

        <Link
          href="/subscription"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Crown className="h-5 w-5 shrink-0 fill-amber-500 text-amber-500" />
            <span>{t("premium")}</span>
          </span>
          <span className="flex items-center gap-2">
            <span className="rounded-full bg-[#eef4ff] px-2 py-0.5 text-[11px] font-semibold text-[#1a73e8]">
              {planCode}
            </span>
            <ChevronRight className="h-4 w-4 text-slate-400" />
          </span>
        </Link>

        <Link
          href="/accounting/journal-entries"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Activity className="h-5 w-5 shrink-0 text-teal-600" />
            <span>{t("activities")}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {/* Group 2: Live Support & Community */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white divide-y divide-slate-100 shadow-2xs">
        <button
          type="button"
          onClick={() => setSupportExpanded((prev) => !prev)}
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Headphones className="h-5 w-5 shrink-0 text-slate-700" />
            <span>{t("liveSupport")}</span>
            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-100">
              <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
            </span>
          </span>
          {supportExpanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {supportExpanded && (
          <div className="bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            {t("helpDesc")}
          </div>
        )}

        <Link
          href="/members"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Users className="h-5 w-5 shrink-0 text-[#1a73e8]" />
            <span>{t("teamMembers")}</span>
          </span>
          <ExternalLink className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {/* Group 3: Organizations & Accounting Modules */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white divide-y divide-slate-100 shadow-2xs">
        <Link
          href="/organizations"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Building2 className="h-5 w-5 shrink-0 text-slate-800" />
            <span>{t("organizations")}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-slate-400" />
        </Link>

        <Link
          href="/accounting"
          className="flex min-h-[52px] items-center justify-between px-4 py-3 hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <LayoutGrid className="h-5 w-5 shrink-0 text-[#1a73e8]" />
            <span>{t("allAccounting")}</span>
          </span>
          <ExternalLink className="h-4 w-4 text-slate-400" />
        </Link>
      </div>

      {/* Group 4: Account Settings, Language, Security, Logout */}
      <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white divide-y divide-slate-100 shadow-2xs">
        <button
          type="button"
          onClick={() => setOrgFormExpanded((prev) => !prev)}
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Settings className="h-5 w-5 shrink-0 text-[#1a73e8]" />
            <span>{t("organizationSettings")}</span>
          </span>
          {orgFormExpanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {orgFormExpanded && (
          <div className="p-3 bg-slate-50/50">
            <OrganizationSettingsForm
              organization={organization}
              canEdit={canEditOrganization}
            />
          </div>
        )}

        <div className="flex min-h-[52px] items-center justify-between px-4 py-3">
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <Globe className="h-5 w-5 shrink-0 text-amber-500" />
            <span>{t("languageRow")}</span>
          </span>
          <LanguageSwitcher persistToAccount />
        </div>

        <button
          type="button"
          onClick={() => setSecurityExpanded((prev) => !prev)}
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left hover:bg-slate-50"
        >
          <span className="flex items-center gap-3 text-sm font-medium text-slate-800">
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-600" />
            <span>{t("security")}</span>
          </span>
          {securityExpanded ? (
            <ChevronDown className="h-4 w-4 text-slate-400" />
          ) : (
            <ChevronRight className="h-4 w-4 text-slate-400" />
          )}
        </button>

        {securityExpanded && (
          <div className="bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
            {t("securityDesc")}
          </div>
        )}

        <button
          type="button"
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex min-h-[52px] w-full items-center justify-between px-4 py-3 text-left text-sm font-semibold text-red-600 hover:bg-red-50"
        >
          <span className="flex items-center gap-3">
            <LogOut className="h-5 w-5 shrink-0" />
            <span>{t("logout")}</span>
          </span>
          <ChevronRight className="h-4 w-4 text-red-300" />
        </button>
      </div>
    </div>
  );
}
