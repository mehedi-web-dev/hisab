import { getTranslations } from "next-intl/server";
import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import {
  getOrganizationSubscription,
  listActivePlans,
} from "@/modules/subscriptions/service";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default async function SubscriptionPage() {
  const t = await getTranslations("subscription");
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);

  const [subscription, plans] = await Promise.all([
    getOrganizationSubscription(context.organization.id),
    listActivePlans(),
  ]);

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-[#0f2744]">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          {t("subtitle", { org: context.organization.name })}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("currentPlanLabel")}</CardTitle>
          <CardDescription>{subscription.plan.description}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-3">
          <div>
            <p className="text-xs font-medium uppercase text-slate-400">
              {t("currentPlanLabel")}
            </p>
            <p className="mt-1 text-lg font-semibold text-slate-900">
              {subscription.plan.name} ({subscription.plan.code})
            </p>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-slate-400">
              {t("statusLabel")}
            </p>
            <div className="mt-1">
              <Badge variant="success">{subscription.status}</Badge>
            </div>
          </div>
          <div>
            <p className="text-xs font-medium uppercase text-slate-400">
              {t("billingCycleLabel")}
            </p>
            <p className="mt-1 text-sm font-medium text-slate-700">
              {subscription.billingCycle}
            </p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("limitsTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-slate-100">
          {subscription.plan.featureLimits.map((limit) => (
            <div
              key={limit.featureKey}
              className="flex items-center justify-between py-3 first:pt-0 last:pb-0"
            >
              <div>
                <p className="text-sm font-medium text-slate-900">
                  {limit.featureKey}
                </p>
                {limit.description && (
                  <p className="text-xs text-slate-500">{limit.description}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!limit.isEnabled ? (
                  <Badge variant="outline">{t("disabled")}</Badge>
                ) : limit.limitValue === null ? (
                  <Badge variant="secondary">{t("unlimited")}</Badge>
                ) : (
                  <Badge variant="default">{limit.limitValue}</Badge>
                )}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-[#0f2744]">
          {t("availablePlansTitle")}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isCurrent = plan.code === subscription.plan.code;
            return (
              <Card
                key={plan.id}
                className={
                  isCurrent ? "border-[#0f2744] ring-1 ring-[#0f2744]/20" : ""
                }
              >
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <CardTitle>{plan.name}</CardTitle>
                    {isCurrent && <Badge variant="default">Current</Badge>}
                  </div>
                  <CardDescription>{plan.description}</CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-2xl font-bold text-[#0f2744]">
                    ${plan.monthlyPrice}
                    <span className="text-xs font-normal text-slate-500">
                      {" "}
                      {t("perMonth")}
                    </span>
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
