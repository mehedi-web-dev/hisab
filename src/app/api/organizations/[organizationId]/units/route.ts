import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { createUnit, listUnits } from "@/modules/catalog/units";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const units = await listUnits(user.id, organizationId);
    return NextResponse.json({ units });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const body = await request.json();

    const unit = await createUnit(user.id, organizationId, body);
    return NextResponse.json({ unit }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
