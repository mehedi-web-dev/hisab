import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getBalanceSheet } from "@/modules/accounting/financial-statements";
import { BalanceSheetClient } from "@/components/accounting/balance-sheet-client";

export default async function BalanceSheetPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const report = await getBalanceSheet(user.id, context.organization.id);

  return (
    <BalanceSheetClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      initialReport={{
        ...report,
        asOfDate: report.asOfDate.toISOString(),
      }}
    />
  );
}
