import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getVendorById, updateVendor } from "@/modules/parties/vendors";

interface RouteParams {
  params: Promise<{ organizationId: string; vendorId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, vendorId } = await params;
    const vendor = await getVendorById(user.id, organizationId, vendorId);
    return NextResponse.json({ vendor });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, vendorId } = await params;
    const body = await request.json();

    const vendor = await updateVendor(user.id, organizationId, vendorId, body);
    return NextResponse.json({ vendor });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
