"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarRange,
  CreditCard,
  Crown,
  FileSpreadsheet,
  FolderTree,
  Grid2x2,
  Landmark,
  LayoutDashboard,
  PieChart,
  Scale,
  Settings,
  ShieldCheck,
  Store,
  TrendingUp,
  UserCheck,
  Users,
  X,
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
  organizations: SwitcherOrganization[];
}

export function DashboardShell({
  children,
  user,
  activeOrganizationId,
  activeRole,
  subscriptionPlanCode = "FREE",
  organizations,
}: DashboardShellProps) {
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");
  const tMobileNav = useTranslations("mobileNav");
  const pathname = usePathname();
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);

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
  const isAccountingActive =
    pathname.startsWith("/accounting") && !isReportsActive;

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
                    ? "bg-blue-700 text-white shadow-xs"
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
                      ? "bg-blue-700 text-white shadow-xs"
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
                      ? "bg-blue-700 text-white shadow-xs"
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
                      ? "bg-blue-700 text-white shadow-xs"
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
    <div className="flex min-h-screen overflow-x-hidden bg-slate-50 text-slate-900 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white shadow-xs">
            H
          </div>
          <span className="text-lg font-bold tracking-tight text-slate-900">
            {tBrand("name")}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-4" aria-label="Sidebar">
          {renderNavLinks()}
        </nav>
      </aside>

      {/* Mobile "More" Bottom Sheet Drawer */}
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 flex items-end lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-[1px]"
            onClick={() => setMoreSheetOpen(false)}
          />
          <div className="relative z-10 max-h-[82vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 pb-8 shadow-2xl">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-slate-300" />
            <div className="mb-4 flex items-center justify-between">
              <span className="text-base font-bold text-slate-900">
                {tMobileNav("allModules")}
              </span>
              <button
                type="button"
                onClick={() => setMoreSheetOpen(false)}
                aria-label={tMobileNav("close")}
                className="rounded-full p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 flex items-center justify-between rounded-2xl border border-slate-200 bg-slate-50 p-3">
              <OrganizationSwitcher
                organizations={organizations}
                activeOrganizationId={activeOrganizationId}
              />
              <LanguageSwitcher persistToAccount />
            </div>

            <nav aria-label="Mobile all modules">
              {renderNavLinks(() => setMoreSheetOpen(false))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile App Top Header */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-2 border-b border-slate-200/90 bg-white/95 px-3.5 backdrop-blur lg:hidden print:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/dashboard"
              className="flex shrink-0 items-center gap-2"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-700 text-sm font-bold text-white shadow-xs">
                H
              </div>
              <span className="text-base font-bold tracking-tight text-slate-900">
                {tBrand("name")}
              </span>
            </Link>
            <div className="hidden min-w-0 sm:block">
              <OrganizationSwitcher
                organizations={organizations}
                activeOrganizationId={activeOrganizationId}
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <Link
              href="/subscription"
              className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-semibold text-blue-700 ring-1 ring-blue-200/70"
              aria-label={tNav("subscription")}
            >
              <Crown className="h-3 w-3" />
              <span>{subscriptionPlanCode}</span>
            </Link>
            <Link
              href="/accounting/journal-entries"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
              aria-label={tMobileNav("activity")}
            >
              <Bell className="h-4.5 w-4.5" />
            </Link>
            <Link
              href="/settings"
              className="flex h-9 w-9 items-center justify-center rounded-full text-slate-600 hover:bg-slate-100"
              aria-label={tNav("settings")}
            >
              <Settings className="h-4.5 w-4.5" />
            </Link>
            <UserMenu
              name={user.name}
              email={user.email}
              role={activeRole}
            />
          </div>
        </header>

        {/* Desktop Header */}
        <header className="sticky top-0 z-30 hidden h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-6 backdrop-blur lg:flex print:hidden">
          <div className="flex items-center gap-3">
            <OrganizationSwitcher
              organizations={organizations}
              activeOrganizationId={activeOrganizationId}
            />
          </div>

          <div className="flex items-center gap-3">
            <Link
              href="/subscription"
              className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700 ring-1 ring-blue-200/70 hover:bg-blue-100"
            >
              <Crown className="h-3.5 w-3.5" />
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

        <main className="flex-1 px-3.5 py-4 pb-24 sm:px-6 sm:py-6 lg:p-8 lg:pb-8 print:p-0">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile primary navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)] lg:hidden print:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          <Link
            href="/dashboard"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              isTransactionsActive ? "text-blue-700" : "text-slate-500"
            }`}
          >
            <ArrowLeftRight className="h-5 w-5" />
            <span className="truncate">{tMobileNav("transactions")}</span>
          </Link>

          <Link
            href="/contacts/customers"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              isContactsActive ? "text-blue-700" : "text-slate-500"
            }`}
          >
            <Users className="h-5 w-5" />
            <span className="truncate">{tMobileNav("contacts")}</span>
          </Link>

          <Link
            href="/accounting"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              isAccountingActive ? "text-blue-700" : "text-slate-500"
            }`}
          >
            <FolderTree className="h-5 w-5" />
            <span className="truncate">{tMobileNav("accounting")}</span>
          </Link>

          <Link
            href="/accounting/reports/income-statement"
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              isReportsActive ? "text-blue-700" : "text-slate-500"
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="truncate">{tMobileNav("reports")}</span>
          </Link>

          <button
            type="button"
            onClick={() => setMoreSheetOpen(true)}
            className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${
              moreSheetOpen ? "text-blue-700" : "text-slate-500"
            }`}
          >
            <Grid2x2 className="h-5 w-5" />
            <span className="truncate">{tMobileNav("more")}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
