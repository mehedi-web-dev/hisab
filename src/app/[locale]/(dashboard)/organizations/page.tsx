import { requireSessionUser } from "@/lib/auth/session";
import { listUserOrganizations } from "@/modules/organizations/service";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { OrganizationsManager } from "@/components/organizations/organizations-manager";

export default async function OrganizationsPage() {
  const user = await requireSessionUser();
  const [context, organizations] = await Promise.all([
    resolveTenantContext(user.id),
    listUserOrganizations(user.id),
  ]);

  return (
    <OrganizationsManager
      organizations={organizations.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        currency: org.currency,
        role: org.role,
        planName: org.planName,
      }))}
      activeOrganizationId={context.organization.id}
    />
  );
}
