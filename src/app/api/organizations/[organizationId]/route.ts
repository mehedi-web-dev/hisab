import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { updateOrganizationSettings } from "@/modules/organizations/service";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const context = await requireOrganizationPermission(
      user.id,
      "organization:read",
      organizationId
    );

    return NextResponse.json({
      organization: context.organization,
      role: context.role,
    });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const body = await request.json();
    const updated = await updateOrganizationSettings(
      user.id,
      organizationId,
      body
    );

    return NextResponse.json({ organization: updated });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
