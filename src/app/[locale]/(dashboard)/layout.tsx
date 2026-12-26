import { redirect } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalEntryStatus } from "@/lib/db/types";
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

  await connectToDatabase();

  const [organizations, subscription, draftCount] = await Promise.all([
    listUserOrganizations(user.id),
    getOrganizationSubscription(tenantContext.organization.id),
    JournalEntryModel.countDocuments({
      organizationId: tenantContext.organization.id,
      status: JournalEntryStatus.DRAFT,
    }),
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
      draftCount={draftCount}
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
