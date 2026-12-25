import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listCustomers } from "@/modules/parties/customers";
import { PartyManagerClient } from "@/components/parties/party-manager-client";

export default async function CustomersPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canWrite = hasPermission(context.role, "accounting:write");
  const result = await listCustomers(user.id, context.organization.id, {
    page: 1,
    limit: 15,
  });

  return (
    <PartyManagerClient
      partyType="CUSTOMER"
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      defaultCurrency={context.organization.currency}
      canWrite={canWrite}
      initialItems={result.customers.map((c) => ({
        id: c.id,
        code: c.customerCode,
        name: c.name,
        email: c.email,
        phone: c.phone,
        alternatePhone: c.alternatePhone,
        companyName: c.companyName,
        billingAddress: c.billingAddress,
        shippingAddress: c.shippingAddress,
        taxId: c.taxId,
        contactPerson: c.contactPerson,
        openingBalance: c.openingBalance,
        openingBalancePosted: c.openingBalancePosted,
        outstandingBalance: c.outstandingBalance,
        currency: c.currency,
        creditLimit: c.creditLimit,
        paymentTerms: c.paymentTerms,
        notes: c.notes,
        isActive: c.isActive,
      }))}
      initialPagination={result.pagination}
    />
  );
}
