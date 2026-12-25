import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getTrialBalance } from "@/modules/accounting/reports";
import { TrialBalanceClient } from "@/components/accounting/trial-balance-client";

export default async function TrialBalancePage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const report = await getTrialBalance(user.id, context.organization.id);

  return (
    <TrialBalanceClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      currency={context.organization.currency}
      initialReport={{
        organizationId: report.organizationId,
        asOfDate: report.asOfDate.toISOString(),
        rows: report.rows,
        totalDebit: report.totalDebit,
        totalCredit: report.totalCredit,
        difference: report.difference,
        isBalanced: report.isBalanced,
      }}
    />
  );
}
