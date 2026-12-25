import { requireSessionUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listVendors } from "@/modules/parties/vendors";
import { PartyManagerClient } from "@/components/parties/party-manager-client";

export default async function VendorsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const canWrite = hasPermission(context.role, "accounting:write");
  const result = await listVendors(user.id, context.organization.id, {
    page: 1,
    limit: 15,
  });

  return (
    <PartyManagerClient
      partyType="VENDOR"
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      defaultCurrency={context.organization.currency}
      canWrite={canWrite}
      initialItems={result.vendors.map((v) => ({
        id: v.id,
        code: v.vendorCode,
        name: v.name,
        email: v.email,
        phone: v.phone,
        alternatePhone: v.alternatePhone,
        companyName: v.companyName,
        billingAddress: v.billingAddress,
        shippingAddress: v.shippingAddress,
        taxId: v.taxId,
        contactPerson: v.contactPerson,
        openingBalance: v.openingBalance,
        openingBalancePosted: v.openingBalancePosted,
        outstandingBalance: v.outstandingBalance,
        currency: v.currency,
        creditLimit: v.creditLimit,
        paymentTerms: v.paymentTerms,
        notes: v.notes,
        isActive: v.isActive,
      }))}
      initialPagination={result.pagination}
    />
  );
}
