import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { listUserOrganizations } from "@/modules/organizations/service";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getOrganizationSubscription } from "@/modules/subscriptions/service";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function DashboardLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  let user;
  try {
    user = await requireSessionUser();
  } catch {
    redirect(`/${locale}/login`);
  }

  let tenantContext;
  try {
    tenantContext = await resolveTenantContext(user.id);
  } catch {
    redirect(`/${locale}/login`);
  }

  const [organizations, subscription] = await Promise.all([
    listUserOrganizations(user.id),
    getOrganizationSubscription(tenantContext.organization.id),
  ]);

  return (
    <DashboardShell
      user={{
        name: user.name,
        email: user.email,
        isSuperAdmin: user.isSuperAdmin,
      }}
      activeOrganizationId={tenantContext.organization.id}
      activeRole={tenantContext.role}
      subscriptionPlanCode={subscription.plan.code}
      organizations={organizations.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        role: org.role,
      }))}
    >
      {children}
    </DashboardShell>
  );
}
