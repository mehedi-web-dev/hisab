import { getTranslations } from "next-intl/server";
import {
  Building2,
  Calendar,
  CreditCard,
  Landmark,
  Receipt,
  Store,
  UserCheck,
  Users,
  Wallet,
} from "lucide-react";
import { Link } from "@/i18n/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { MembershipModel } from "@/lib/db/models/membership.model";
import { CustomerModel } from "@/lib/db/models/parties/customer.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import { minorUnitsToFixed, parseDecimalToMinorUnits } from "@/lib/db/types";
import { formatLocaleAmount } from "@/lib/accounting/report-export";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getPartyOutstandingBalancesMap } from "@/modules/parties/subledger";
import { getOrganizationSubscription } from "@/modules/subscriptions/service";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function DashboardOverviewPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("dashboard");
  const tCommon = await getTranslations("common");
  const tRoles = await getTranslations("roles");

  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);

  await connectToDatabase();

  const [memberCount, subscription, customers, vendors] = await Promise.all([
    MembershipModel.countDocuments({
      organizationId: context.organization.id,
      isActive: true,
    }),
    getOrganizationSubscription(context.organization.id),
    CustomerModel.find({ organizationId: context.organization.id })
      .select("_id isActive")
      .lean(),
    VendorModel.find({ organizationId: context.organization.id })
      .select("_id isActive")
      .lean(),
  ]);

  const [customerBalances, vendorBalances] = await Promise.all([
    getPartyOutstandingBalancesMap(
      context.organization.id,
      "CUSTOMER",
      customers.map((c) => c._id)
    ),
    getPartyOutstandingBalancesMap(
      context.organization.id,
      "VENDOR",
      vendors.map((v) => v._id)
    ),
  ]);

  let totalReceivablesUnits = BigInt(0);
  for (const val of customerBalances.values()) {
    totalReceivablesUnits += parseDecimalToMinorUnits(val);
  }

  let totalPayablesUnits = BigInt(0);
  for (const val of vendorBalances.values()) {
    totalPayablesUnits += parseDecimalToMinorUnits(val);
  }

  const activeCustomerCount = customers.filter((c) => c.isActive).length;
  const activeVendorCount = vendors.filter((v) => v.isActive).length;
  const totalReceivables = minorUnitsToFixed(totalReceivablesUnits);
  const totalPayables = minorUnitsToFixed(totalPayablesUnits);

  const formattedCreatedDate = new Intl.DateTimeFormat(
    locale === "bn" ? "bn-BD" : "en-US",
    {
      year: "numeric",
      month: "long",
      day: "numeric",
    }
  ).format(context.organization.createdAt);

  const placeholderCards = [
    {
      title: t("placeholderCashTitle"),
      description: t("placeholderCashDesc"),
      icon: Landmark,
    },
    {
      title: t("placeholderReceivablesTitle"),
      description: t("placeholderReceivablesDesc"),
      icon: Receipt,
    },
    {
      title: t("placeholderPayablesTitle"),
      description: t("placeholderPayablesDesc"),
      icon: Wallet,
    },
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("welcome", { name: user.name ?? user.email })}
        </p>
      </div>

      {/* Real Tenant & Subscription Summary */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("activeOrgLabel")}
            </CardTitle>
            <Building2 className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="truncate text-lg font-semibold text-slate-900">
              {context.organization.name}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {context.organization.currency} · {context.organization.slug}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("yourRole")}
            </CardTitle>
            <Users className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold text-slate-900">
              {tRoles(context.role)}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {memberCount} {t("memberCount")}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("currentPlan")}
            </CardTitle>
            <CreditCard className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold text-slate-900">
                {subscription.plan.name}
              </span>
              <Badge variant="success">{subscription.status}</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {subscription.plan.code}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t("createdOn")}
            </CardTitle>
            <Calendar className="h-4 w-4 text-[#0f2744]" />
          </CardHeader>
          <CardContent>
            <div className="text-lg font-semibold text-slate-900">
              {formattedCreatedDate}
            </div>
            <p className="mt-1 text-xs text-slate-500">
              {t("fiscalYearStart")}: {context.organization.fiscalYearStartMonth}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Business Contacts Summary */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0f2744]">
          {t("contactsSummaryTitle")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("totalCustomers")}
              </CardTitle>
              <UserCheck className="h-4 w-4 text-[#0f2744]" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {customers.length}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {t("activeCustomers", { count: activeCustomerCount })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("totalReceivables")}
              </CardTitle>
              <Receipt className="h-4 w-4 text-[#0f2744]" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {context.organization.currency}{" "}
                {formatLocaleAmount(totalReceivables, locale)}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("totalVendors")}
              </CardTitle>
              <Store className="h-4 w-4 text-[#0f2744]" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-slate-900">
                {vendors.length}
              </div>
              <p className="mt-1 text-xs text-slate-500">
                {t("activeVendors", { count: activeVendorCount })}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-xs font-medium uppercase tracking-wider text-slate-500">
                {t("totalPayables")}
              </CardTitle>
              <Wallet className="h-4 w-4 text-[#0f2744]" />
            </CardHeader>
            <CardContent>
              <div className="text-xl font-bold text-slate-900 tabular-nums">
                {context.organization.currency}{" "}
                {formatLocaleAmount(totalPayables, locale)}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Quick Foundation Actions */}
      <Card>
        <CardHeader>
          <CardTitle>{t("quickActionsTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Link
            href="/organizations"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("createOrg")}
          </Link>
          <Link
            href="/members"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("manageMembers")}
          </Link>
          <Link
            href="/subscription"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("viewPlan")}
          </Link>
          <Link
            href="/settings"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            {t("manageOrg")}
          </Link>
        </CardContent>
      </Card>

      {/* Clearly Labeled Phase 2 Placeholder Section */}
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[#0f2744]">
            {t("placeholderSectionTitle")}
          </h2>
          <p className="text-sm text-slate-500">{t("placeholderSectionDesc")}</p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {placeholderCards.map((item) => {
            const Icon = item.icon;
            return (
              <Card
                key={item.title}
                className="border-dashed border-slate-300 bg-slate-50/60"
              >
                <CardHeader className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Icon className="h-5 w-5 text-slate-400" />
                    <Badge variant="muted">{tCommon("placeholderBadge")}</Badge>
                  </div>
                  <CardTitle className="text-slate-700">{item.title}</CardTitle>
                  <CardDescription>{item.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-slate-400">
                    {tCommon("notAvailableYet")}
                  </p>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
