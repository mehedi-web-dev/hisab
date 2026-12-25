import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getFiscalYearWindowForDate } from "@/modules/accounting/fiscal-periods";
import { getCashFlowStatement } from "@/modules/accounting/cash-flow";
import { CashFlowClient } from "@/components/accounting/cash-flow-client";

export default async function CashFlowPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const now = new Date();
  const fyWindow = getFiscalYearWindowForDate(
    now,
    context.organization.fiscalYearStartMonth
  );

  const report = await getCashFlowStatement(user.id, context.organization.id, {
    startDate: fyWindow.startDate,
    endDate: now,
  });

  return (
    <CashFlowClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      initialReport={{
        ...report,
        startDate: report.startDate.toISOString(),
        endDate: report.endDate.toISOString(),
      }}
    />
  );
}
