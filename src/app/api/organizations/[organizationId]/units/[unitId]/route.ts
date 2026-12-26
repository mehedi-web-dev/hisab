import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { deleteUnit, updateUnit } from "@/modules/catalog/units";

interface RouteParams {
  params: Promise<{ organizationId: string; unitId: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, unitId } = await params;
    const body = await request.json();

    const unit = await updateUnit(user.id, organizationId, unitId, body);
    return NextResponse.json({ unit });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, unitId } = await params;
    const result = await deleteUnit(user.id, organizationId, unitId);
    return NextResponse.json(result);
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
