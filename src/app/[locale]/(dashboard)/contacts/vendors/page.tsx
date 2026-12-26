import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { CustomerModel } from "@/lib/db/models/parties/customer.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import { minorUnitsToFixed, parseDecimalToMinorUnits } from "@/lib/db/types";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getPartyOutstandingBalancesMap } from "@/modules/parties/subledger";
import { listVendors } from "@/modules/parties/vendors";
import { PartyManagerClient } from "@/components/parties/party-manager-client";

export default async function VendorsPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const organizationId = context.organization.id;
  const canWrite = hasPermission(context.role, "accounting:write");

  await connectToDatabase();

  const [result, allCustomerIds, allVendorIds] = await Promise.all([
    listVendors(user.id, organizationId, { page: 1, limit: 15 }),
    CustomerModel.find({ organizationId }).select("_id").lean(),
    VendorModel.find({ organizationId }).select("_id").lean(),
  ]);

  const [customerBalances, vendorBalances] = await Promise.all([
    getPartyOutstandingBalancesMap(
      organizationId,
      "CUSTOMER",
      allCustomerIds.map((c) => c._id)
    ),
    getPartyOutstandingBalancesMap(
      organizationId,
      "VENDOR",
      allVendorIds.map((v) => v._id)
    ),
  ]);

  let receivableUnits = BigInt(0);
  for (const val of customerBalances.values()) {
    receivableUnits += parseDecimalToMinorUnits(val);
  }
  let payableUnits = BigInt(0);
  for (const val of vendorBalances.values()) {
    payableUnits += parseDecimalToMinorUnits(val);
  }

  return (
    <PartyManagerClient
      partyType="VENDOR"
      organizationId={organizationId}
      organizationName={context.organization.name}
      defaultCurrency={context.organization.currency}
      canWrite={canWrite}
      summaryTotals={{
        receivable: minorUnitsToFixed(receivableUnits),
        payable: minorUnitsToFixed(payableUnits),
        totalContacts: allCustomerIds.length + allVendorIds.length,
      }}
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
