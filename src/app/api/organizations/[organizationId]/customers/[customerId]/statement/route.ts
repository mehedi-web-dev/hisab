import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getCustomerStatement } from "@/modules/parties/customers";

interface RouteParams {
  params: Promise<{ organizationId: string; customerId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, customerId } = await params;
    const { searchParams } = new URL(request.url);

    const statement = await getCustomerStatement(
      user.id,
      organizationId,
      customerId,
      {
        fromDate: searchParams.get("fromDate") ?? undefined,
        toDate: searchParams.get("toDate") ?? undefined,
      }
    );

    return NextResponse.json({ statement });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
