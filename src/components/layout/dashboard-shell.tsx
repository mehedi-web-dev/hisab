"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  ArrowUpDown,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarRange,
  CreditCard,
  Crown,
  FileSpreadsheet,
  FolderTree,
  Landmark,
  LayoutDashboard,
  ListChecks,
  Menu,
  PieChart,
  PlusSquare,
  Scale,
  Settings,
  ShieldCheck,
  Star,
  Store,
  TrendingUp,
  UserCheck,
  Users,
  X,
  Zap,
} from "lucide-react";
import { Link, usePathname } from "@/i18n/navigation";
import { LanguageSwitcher } from "@/components/shared/language-switcher";
import {
  OrganizationSwitcher,
  type SwitcherOrganization,
} from "@/components/shared/organization-switcher";
import { UserMenu } from "@/components/shared/user-menu";

interface DashboardShellProps {
  children: React.ReactNode;
  user: {
    name: string | null;
    email: string;
    isSuperAdmin: boolean;
  };
  activeOrganizationId: string;
  activeRole: string;
  subscriptionPlanCode?: string;
  draftCount?: number;
  organizations: SwitcherOrganization[];
}

export function DashboardShell({
  children,
  user,
  activeOrganizationId,
  activeRole,
  subscriptionPlanCode = "FREE",
  draftCount = 0,
  organizations,
}: DashboardShellProps) {
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");
  const tMobileNav = useTranslations("mobileNav");
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const primaryNavItems = [
    { href: "/dashboard", label: tNav("overview"), icon: LayoutDashboard },
    { href: "/organizations", label: tNav("organizations"), icon: Building2 },
    { href: "/members", label: tNav("members"), icon: Users },
    { href: "/subscription", label: tNav("subscription"), icon: CreditCard },
    { href: "/settings", label: tNav("settings"), icon: Settings },
  ];

  if (user.isSuperAdmin) {
    primaryNavItems.push({
      href: "/admin",
      label: tNav("admin"),
      icon: ShieldCheck,
    });
  }

  const accountingNavItems = [
    {
      href: "/accounting",
      label: tNav("accountingOverview"),
      icon: Landmark,
      exact: true,
    },
    {
      href: "/accounting/accounts",
      label: tNav("chartOfAccounts"),
      icon: FolderTree,
      exact: false,
    },
    {
      href: "/accounting/journal-entries",
      label: tNav("journalEntries"),
      icon: FileSpreadsheet,
      exact: false,
    },
    {
      href: "/accounting/fiscal-periods",
      label: tNav("fiscalPeriods"),
      icon: CalendarRange,
      exact: false,
    },
    {
      href: "/accounting/general-ledger",
      label: tNav("generalLedger"),
      icon: BookOpen,
      exact: false,
    },
    {
      href: "/accounting/trial-balance",
      label: tNav("trialBalance"),
      icon: Scale,
      exact: false,
    },
  ];

  const financialReportsNavItems = [
    {
      href: "/accounting/reports/balance-sheet",
      label: tNav("balanceSheet"),
      icon: PieChart,
    },
    {
      href: "/accounting/reports/income-statement",
      label: tNav("incomeStatement"),
      icon: TrendingUp,
    },
    {
      href: "/accounting/reports/cash-flow",
      label: tNav("cashFlow"),
      icon: ArrowLeftRight,
    },
    {
      href: "/accounting/reports/financial-comparison",
      label: tNav("financialComparison"),
      icon: BarChart3,
    },
  ];

  const contactsNavItems = [
    {
      href: "/contacts/customers",
      label: tNav("customers"),
      icon: UserCheck,
    },
    {
      href: "/contacts/vendors",
      label: tNav("vendors"),
      icon: Store,
    },
  ];

  const isTransactionsActive =
    pathname === "/dashboard" || pathname.startsWith("/dashboard/");
  const isContactsActive = pathname.startsWith("/contacts");
  const isReportsActive = pathname.startsWith("/accounting/reports");
  const isJournalActive = pathname.startsWith("/accounting/journal-entries");
  const isAccountingActive =
    pathname.startsWith("/accounting") && !isReportsActive && !isJournalActive;
  const isSettingsPage = pathname === "/settings";

  const initials = (user.name ?? user.email).slice(0, 2).toUpperCase();

  function renderNavLinks(onNavigate?: () => void) {
    return (
      <>
        <div className="space-y-1">
          {primaryNavItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#1a73e8] text-white shadow-xs"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {tNav("accountingSection")}
          </p>
          <div className="space-y-1">
            {accountingNavItems.map((item) => {
              const Icon = item.icon;
              const isActive = item.exact
                ? pathname === item.href
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1a73e8] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {tNav("financialReportsSection")}
          </p>
          <div className="space-y-1">
            {financialReportsNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1a73e8] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <p className="px-3 pb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
            {tNav("contactsSection")}
          </p>
          <div className="space-y-1">
            {contactsNavItems.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onNavigate}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#1a73e8] text-white shadow-xs"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </>
    );
  }

  return (
    <div className="flex min-h-screen overflow-x-hidden bg-[#f4f6fa] text-slate-900 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200/80 bg-white lg:flex print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-100 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#1a73e8] text-white">
            <Zap className="h-4.5 w-4.5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-[#1a73e8]">
            {tBrand("name")}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-4" aria-label="Sidebar">
          {renderNavLinks()}
        </nav>
      </aside>

      {/* Mobile Full Module Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-slate-100 px-4">
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1a73e8] text-white">
                  <Zap className="h-4 w-4" />
                </div>
                <span className="text-base font-bold text-[#1a73e8]">
                  {tBrand("name")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label={tMobileNav("close")}
                className="rounded-full p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="border-b border-slate-100 bg-slate-50/70 p-3 space-y-2">
              <OrganizationSwitcher
                organizations={organizations}
                activeOrganizationId={activeOrganizationId}
              />
              <LanguageSwitcher persistToAccount />
            </div>
            <nav className="flex-1 overflow-y-auto p-3" aria-label="Mobile drawer">
              {renderNavLinks(() => setDrawerOpen(false))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Reference-Matched Mobile Header + 6-Icon Secondary Navigation Strip */}
        {!isSettingsPage && (
          <div className="sticky top-0 z-30 bg-white lg:hidden print:hidden">
            {/* Top Brand Row */}
            <header className="flex h-14 items-center justify-between px-3.5">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Menu"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-[#1a73e8] hover:bg-blue-50"
                >
                  <Zap className="h-5 w-5 stroke-[2.2]" />
                </button>
                <Link
                  href="/dashboard"
                  className="text-lg font-bold tracking-tight text-[#1a73e8]"
                >
                  {tBrand("name")}
                </Link>
              </div>

              <div className="flex items-center gap-2.5">
                <Link
                  href="/subscription"
                  className="inline-flex items-center gap-1 rounded-full bg-[#eef4ff] px-2.5 py-1 text-xs font-semibold text-[#1a73e8]"
                >
                  <Star className="h-3.5 w-3.5 fill-[#1a73e8] text-[#1a73e8]" />
                  <span>{subscriptionPlanCode}</span>
                </Link>

                <Link
                  href="/accounting/journal-entries"
                  aria-label={tMobileNav("activity")}
                  className="relative flex h-8 w-8 items-center justify-center rounded-full text-slate-800 hover:bg-slate-100"
                >
                  <Bell className="h-5 w-5 fill-slate-800 text-slate-800" />
                  {draftCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                      {draftCount > 9 ? "9+" : draftCount}
                    </span>
                  )}
                </Link>

                <Link
                  href="/subscription"
                  aria-label={tNav("subscription")}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-amber-500 hover:bg-amber-50"
                >
                  <Crown className="h-5 w-5 fill-amber-500 text-amber-500" />
                </Link>

                <Link
                  href="/settings"
                  aria-label={tNav("settings")}
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-800 hover:bg-slate-100"
                >
                  <Settings className="h-5 w-5 fill-slate-800 text-slate-800" />
                </Link>
              </div>
            </header>

            {/* 6-Icon Secondary Navigation Strip */}
            <nav
              aria-label="Mobile icon navigation"
              className="grid grid-cols-6 border-b border-slate-100 bg-white px-2 pt-1"
            >
              <Link
                href="/dashboard"
                aria-label={tMobileNav("transactions")}
                className="flex flex-col items-center justify-center pb-2"
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                    isTransactionsActive
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <ArrowLeftRight className="h-4 w-4" />
                </span>
                <span
                  className={`mt-1.5 h-0.5 w-6 rounded-full ${
                    isTransactionsActive ? "bg-[#1a73e8]" : "bg-transparent"
                  }`}
                />
              </Link>

              <Link
                href="/contacts/customers"
                aria-label={tMobileNav("contacts")}
                className="flex flex-col items-center justify-center pb-2"
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                    isContactsActive
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <ArrowUpDown className="h-4 w-4" />
                </span>
                <span
                  className={`mt-1.5 h-0.5 w-6 rounded-full ${
                    isContactsActive ? "bg-[#1a73e8]" : "bg-transparent"
                  }`}
                />
              </Link>

              <Link
                href="/accounting"
                aria-label={tMobileNav("accounting")}
                className="flex flex-col items-center justify-center pb-2"
              >
                <span
                  className={`flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                    isAccountingActive
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <ListChecks className="h-4 w-4" />
                </span>
                <span
                  className={`mt-1.5 h-0.5 w-6 rounded-full ${
                    isAccountingActive ? "bg-[#1a73e8]" : "bg-transparent"
                  }`}
                />
              </Link>

              <Link
                href="/accounting/reports/income-statement"
                aria-label={tMobileNav("reports")}
                className="relative flex flex-col items-center justify-center pb-2"
              >
                <span
                  className={`relative flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                    isReportsActive
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <TrendingUp className="h-4 w-4" />
                  <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1a73e8] text-white">
                    <Crown className="h-2 w-2" />
                  </span>
                </span>
                <span
                  className={`mt-1.5 h-0.5 w-6 rounded-full ${
                    isReportsActive ? "bg-[#1a73e8]" : "bg-transparent"
                  }`}
                />
              </Link>

              <Link
                href="/accounting/journal-entries"
                aria-label={tNav("journalEntries")}
                className="relative flex flex-col items-center justify-center pb-2"
              >
                <span
                  className={`relative flex h-7 w-7 items-center justify-center rounded-lg border transition-colors ${
                    isJournalActive
                      ? "border-[#1a73e8] bg-[#1a73e8] text-white"
                      : "border-slate-300 bg-white text-slate-500"
                  }`}
                >
                  <PlusSquare className="h-4 w-4" />
                  <span className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#1a73e8] text-white">
                    <Crown className="h-2 w-2" />
                  </span>
                </span>
                <span
                  className={`mt-1.5 h-0.5 w-6 rounded-full ${
                    isJournalActive ? "bg-[#1a73e8]" : "bg-transparent"
                  }`}
                />
              </Link>

              <Link
                href="/settings"
                aria-label={tNav("settings")}
                className="flex flex-col items-center justify-center pb-2"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-900 text-[11px] font-bold text-white">
                  {initials}
                </span>
                <span className="mt-1.5 h-0.5 w-6 rounded-full bg-transparent" />
              </Link>
            </nav>
          </div>
        )}

        {/* Desktop Header */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 backdrop-blur lg:flex print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <OrganizationSwitcher
              organizations={organizations}
              activeOrganizationId={activeOrganizationId}
            />
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/subscription"
              className="inline-flex items-center gap-1.5 rounded-full bg-[#eef4ff] px-3 py-1 text-xs font-semibold text-[#1a73e8] hover:bg-blue-100"
            >
              <Crown className="h-3.5 w-3.5 text-amber-500" />
              <span>{subscriptionPlanCode}</span>
            </Link>
            <LanguageSwitcher persistToAccount />
            <UserMenu
              name={user.name}
              email={user.email}
              role={activeRole}
            />
          </div>
        </header>

        <main className="flex-1 px-3 py-3 pb-24 sm:px-6 sm:py-6 lg:p-8 print:p-0">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
