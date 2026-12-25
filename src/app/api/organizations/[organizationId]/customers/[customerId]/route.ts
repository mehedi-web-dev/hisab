import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getCustomerById, updateCustomer } from "@/modules/parties/customers";

interface RouteParams {
  params: Promise<{ organizationId: string; customerId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, customerId } = await params;
    const customer = await getCustomerById(user.id, organizationId, customerId);
    return NextResponse.json({ customer });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, customerId } = await params;
    const body = await request.json();

    const customer = await updateCustomer(
      user.id,
      organizationId,
      customerId,
      body
    );
    return NextResponse.json({ customer });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
