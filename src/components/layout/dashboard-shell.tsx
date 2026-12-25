"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import {
  ArrowLeftRight,
  BarChart3,
  BookOpen,
  Building2,
  CalendarRange,
  CreditCard,
  FileSpreadsheet,
  FolderTree,
  Landmark,
  LayoutDashboard,
  Menu,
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
  organizations: SwitcherOrganization[];
}

export function DashboardShell({
  children,
  user,
  activeOrganizationId,
  activeRole,
  organizations,
}: DashboardShellProps) {
  const tBrand = useTranslations("brand");
  const tNav = useTranslations("nav");
  const pathname = usePathname();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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
                className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-[#0f2744] text-white"
                    : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>

        <div className="mt-6 pt-4 border-t border-slate-200">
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
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0f2744] text-white"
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
        <div className="mt-6 pt-4 border-t border-slate-200">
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
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0f2744] text-white"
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

        <div className="mt-6 pt-4 border-t border-slate-200">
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
                  className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? "bg-[#0f2744] text-white"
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
    <div className="flex min-h-screen bg-slate-50 text-slate-900 print:bg-white">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 flex-col border-r border-slate-200 bg-white lg:flex print:hidden">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f2744] text-sm font-bold text-white">
            H
          </div>
          <span className="text-lg font-bold tracking-tight text-[#0f2744]">
            {tBrand("name")}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto p-4" aria-label="Sidebar">
          {renderNavLinks()}
        </nav>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <span className="text-lg font-bold text-[#0f2744]">
                {tBrand("name")}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto p-4">
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 print:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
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

          <div className="flex items-center gap-2.5">
            <LanguageSwitcher persistToAccount />
            <UserMenu
              name={user.name}
              email={user.email}
              role={activeRole}
            />
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 print:p-0">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
