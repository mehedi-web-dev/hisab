import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listFiscalPeriods } from "@/modules/accounting/fiscal-periods";
import { FiscalPeriodsClient } from "@/components/accounting/fiscal-periods-client";

export default async function FiscalPeriodsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canManagePeriods = hasPermission(context.role, "accounting:approve");
  const periods = await listFiscalPeriods(user.id, context.organization.id);

  return (
    <FiscalPeriodsClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      canManagePeriods={canManagePeriods}
      initialPeriods={periods.map((p) => ({
        id: p.id,
        fiscalYear: p.fiscalYear,
        periodNumber: p.periodNumber,
        name: p.name,
        startDate: p.startDate.toISOString(),
        endDate: p.endDate.toISOString(),
        status: p.status,
      }))}
    />
  );
}
