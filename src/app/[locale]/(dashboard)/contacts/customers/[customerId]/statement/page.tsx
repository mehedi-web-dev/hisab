import { notFound } from "next/navigation";
import { requireSessionUser } from "@/lib/auth/session";
import { resolveTenantContext } from "@/modules/organizations/tenant";
import {
  getCustomerById,
  getCustomerStatement,
} from "@/modules/parties/customers";
import { PartyStatementClient } from "@/components/parties/party-statement-client";

export default async function CustomerStatementPage({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const { customerId } = await params;
  const user = await requireSessionUser();
  const context = await resolveTenantContext(user.id);

  let customer;
  let statement;
  try {
    [customer, statement] = await Promise.all([
      getCustomerById(user.id, context.organization.id, customerId),
      getCustomerStatement(user.id, context.organization.id, customerId, {}),
    ]);
  } catch {
    notFound();
  }

  return (
    <PartyStatementClient
      partyType="CUSTOMER"
      organizationId={context.organization.id}
      organizationName={context.organization.name}
      partyDetails={{
        email: customer.email,
        phone: customer.phone,
        companyName: customer.companyName,
        billingAddress: customer.billingAddress,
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
