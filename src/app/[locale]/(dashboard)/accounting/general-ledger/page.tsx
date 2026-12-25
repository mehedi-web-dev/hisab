import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listAccounts } from "@/modules/accounting/chart-of-accounts";
import { getGeneralLedger } from "@/modules/accounting/reports";
import { GeneralLedgerClient } from "@/components/accounting/general-ledger-client";

export default async function GeneralLedgerPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);

  const [accounts, ledger] = await Promise.all([
    listAccounts(user.id, context.organization.id),
    getGeneralLedger(user.id, context.organization.id),
  ]);

  return (
    <GeneralLedgerClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      currency={context.organization.currency}
      accounts={accounts.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
      }))}
      initialLedger={ledger.map((item) => ({
        accountId: item.accountId,
        accountCode: item.accountCode,
        accountName: item.accountName,
        accountType: item.accountType,
        openingBalance: item.openingBalance,
        totalDebit: item.totalDebit,
        totalCredit: item.totalCredit,
        closingBalance: item.closingBalance,
        transactions: item.transactions.map((tx) => ({
          entryId: tx.entryId,
          entryNumber: tx.entryNumber,
          entryDate: tx.entryDate.toISOString(),
          reference: tx.reference,
          description: tx.description,
          debit: tx.debit,
          credit: tx.credit,
          runningBalance: tx.runningBalance,
        })),
      }))}
    />
  );
}
