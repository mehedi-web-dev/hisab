import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { OrganizationSettingsForm } from "@/components/organizations/organization-settings-form";

export default async function SettingsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canEdit = hasPermission(context.role, "organization:update");

  return (
    <OrganizationSettingsForm
      organization={{
        id: context.organization.id,
        name: context.organization.name,
        slug: context.organization.slug,
        currency: context.organization.currency,
        timezone: context.organization.timezone,
        fiscalYearStartMonth: context.organization.fiscalYearStartMonth,
      }}
      canEdit={canEdit}
    />
  );
}
