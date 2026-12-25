import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getFiscalYearWindowForDate } from "@/modules/accounting/fiscal-periods";
import { getIncomeStatement } from "@/modules/accounting/financial-statements";
import { IncomeStatementClient } from "@/components/accounting/income-statement-client";

export default async function IncomeStatementPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const now = new Date();
  const fyWindow = getFiscalYearWindowForDate(
    now,
    context.organization.fiscalYearStartMonth
  );

  const report = await getIncomeStatement(user.id, context.organization.id, {
    startDate: fyWindow.startDate,
    endDate: now,
    comparePrevious: true,
  });

  return (
    <IncomeStatementClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      initialReport={{
        organizationId: report.organizationId,
        currency: report.currency,
        current: {
          ...report.current,
          startDate: report.current.startDate.toISOString(),
          endDate: report.current.endDate.toISOString(),
        },
        previous: report.previous
          ? {
              ...report.previous,
              startDate: report.previous.startDate.toISOString(),
              endDate: report.previous.endDate.toISOString(),
            }
          : null,
        comparison: report.comparison,
      }}
    />
  );
}
