import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listAccounts } from "@/modules/accounting/chart-of-accounts";
import { listJournalEntries } from "@/modules/accounting/journal-entries";
import { JournalEntriesClient } from "@/components/accounting/journal-entries-client";

export default async function JournalEntriesPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canWrite = hasPermission(context.role, "accounting:write");
  const canApprove = hasPermission(context.role, "accounting:approve");

  const [accounts, entries] = await Promise.all([
    listAccounts(user.id, context.organization.id, { activeOnly: true }),
    listJournalEntries(user.id, context.organization.id),
  ]);

  return (
    <JournalEntriesClient
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      currency={context.organization.currency}
      canWrite={canWrite}
      canApprove={canApprove}
      accounts={accounts.map((a) => ({
        id: a.id,
        code: a.code,
        name: a.name,
      }))}
      initialEntries={entries.map((e) => ({
        id: e.id,
        entryNumber: e.entryNumber,
        entryType: e.entryType,
        entryDate: e.entryDate.toISOString(),
        description: e.description,
        reference: e.reference,
        status: e.status,
        totalDebit: e.totalDebit,
        totalCredit: e.totalCredit,
        reversedByEntryId: e.reversedByEntryId,
      }))}
    />
  );
}
