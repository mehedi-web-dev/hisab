import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listAccounts } from "@/modules/accounting/chart-of-accounts";
import { ChartOfAccountsClient } from "@/components/accounting/chart-of-accounts-client";

export default async function ChartOfAccountsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canWrite = hasPermission(context.role, "accounting:write");
  const accounts = await listAccounts(user.id, context.organization.id);

  return (
    <ChartOfAccountsClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      defaultCurrency={context.organization.currency}
      canWrite={canWrite}
      initialAccounts={accounts.map((a) => ({
        id: a.id,
        organizationId: a.organizationId,
        code: a.code,
        name: a.name,
        type: a.type,
        category: a.category,
        subcategory: a.subcategory,
        parentAccountId: a.parentAccountId,
        currency: a.currency,
        isSystem: a.isSystem,
        isActive: a.isActive,
        description: a.description,
      }))}
    />
  );
}
