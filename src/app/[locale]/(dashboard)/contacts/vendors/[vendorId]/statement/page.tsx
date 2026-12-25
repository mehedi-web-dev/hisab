import { notFound } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import { getVendorById, getVendorStatement } from "@/modules/parties/vendors";
import { PartyStatementClient } from "@/components/parties/party-statement-client";

export default async function VendorStatementPage({
  params,
}: {
  params: Promise<{ vendorId: string }>;
}) {
  const { vendorId } = await params;
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);

  let vendor;
  let statement;
  try {
    [vendor, statement] = await Promise.all([
      getVendorById(user.id, context.organization.id, vendorId),
      getVendorStatement(user.id, context.organization.id, vendorId, {}),
    ]);
  } catch {
    notFound();
  }

  return (
    <PartyStatementClient
      partyType="VENDOR"
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      partyDetails={{
        email: vendor.email,
        phone: vendor.phone,
        companyName: vendor.companyName,
        billingAddress: vendor.billingAddress,
      }}
      initialStatement={{
        ...statement,
        fromDate: statement.fromDate ? statement.fromDate.toISOString() : null,
        toDate: statement.toDate ? statement.toDate.toISOString() : null,
        transactions: statement.transactions.map((tx) => ({
          ...tx,
          entryDate: tx.entryDate.toISOString(),
        })),
      }}
    />
  );
}
