import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getVendorStatement } from "@/modules/parties/vendors";

interface RouteParams {
  params: Promise<{ organizationId: string; vendorId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, vendorId } = await params;
    const { searchParams } = new URL(request.url);

    const statement = await getVendorStatement(
      user.id,
      organizationId,
      vendorId,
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
