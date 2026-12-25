import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getFiscalYearWindowForDate } from "@/modules/accounting/fiscal-periods";
import { getFinancialComparison } from "@/modules/accounting/financial-comparison";
import { FinancialComparisonClient } from "@/components/accounting/financial-comparison-client";

export default async function FinancialComparisonPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const now = new Date();
  const fyWindow = getFiscalYearWindowForDate(
    now,
    context.organization.fiscalYearStartMonth
  );

  const report = await getFinancialComparison(
    user.id,
    context.organization.id,
    {
      startDate: fyWindow.startDate,
      endDate: now,
    }
  );

  return (
    <FinancialComparisonClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      initialReport={{
        organizationId: report.organizationId,
        currency: report.currency,
        currentPeriod: {
          startDate: report.currentPeriod.startDate.toISOString(),
          endDate: report.currentPeriod.endDate.toISOString(),
        },
        previousPeriod: {
          startDate: report.previousPeriod.startDate.toISOString(),
          endDate: report.previousPeriod.endDate.toISOString(),
        },
        incomeStatementComparison: report.incomeStatementComparison,
        balanceSheetComparison: {
          ...report.balanceSheetComparison,
          currentAsOfDate:
            report.balanceSheetComparison.currentAsOfDate.toISOString(),
          previousAsOfDate:
            report.balanceSheetComparison.previousAsOfDate.toISOString(),
        },
      }}
    />
  );
}
