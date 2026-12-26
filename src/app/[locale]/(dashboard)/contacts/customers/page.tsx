import { requireSessionUser } from "@/lib/auth/session";
import { connectToDatabase } from "@/lib/db/mongodb";
import { CustomerModel } from "@/lib/db/models/parties/customer.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import { minorUnitsToFixed, parseDecimalToMinorUnits } from "@/lib/db/types";
import { hasPermission } from "@/lib/permissions/roles";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { listCustomers } from "@/modules/parties/customers";
import { getPartyOutstandingBalancesMap } from "@/modules/parties/subledger";
import { PartyManagerClient } from "@/components/parties/party-manager-client";

export default async function CustomersPage() {
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);
  const organizationId = context.organization.id;
  const canWrite = hasPermission(context.role, "accounting:write");

  await connectToDatabase();

  const [result, allCustomerIds, allVendorIds] = await Promise.all([
    listCustomers(user.id, organizationId, { page: 1, limit: 15 }),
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
      partyType="CUSTOMER"
      organizationId={organizationId}
      organizationName={context.organization.name}
      defaultCurrency={context.organization.currency}
      canWrite={canWrite}
      summaryTotals={{
        receivable: minorUnitsToFixed(receivableUnits),
        payable: minorUnitsToFixed(payableUnits),
        totalContacts: allCustomerIds.length + allVendorIds.length,
      }}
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
