import { getTranslations } from "next-intl/server";
import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getOrganizationSubscription } from "@/modules/subscriptions/service";
import { MobileSettingsHub } from "@/components/settings/mobile-settings-hub";

export default async function SettingsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const subscription = await getOrganizationSubscription(context.organization.id);
  const tRoles = await getTranslations("roles");
  const canEdit = hasPermission(context.role, "organization:update");

  return (
    <MobileSettingsHub
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
      }}
      roleLabel={tRoles(context.role)}
      planName={subscription.plan.name}
      planCode={subscription.plan.code}
      organization={{
        id: context.organization.id,
        name: context.organization.name,
        slug: context.organization.slug,
        currency: context.organization.currency,
        timezone: context.organization.timezone,
        fiscalYearStartMonth: context.organization.fiscalYearStartMonth,
      }}
      canEditOrganization={canEdit}
    />
  );
}
