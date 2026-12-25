import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { switchOrganizationSchema } from "@/lib/validation/organization";
import { switchActiveOrganization } from "@/modules/organizations/service";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const body = await request.json();
    const { organizationId } = switchOrganizationSchema.parse(body);

    const context = await switchActiveOrganization(user.id, organizationId);

    return NextResponse.json({
      activeOrganizationId: context.organization.id,
      organization: {
        id: context.organization.id,
        name: context.organization.name,
        slug: context.organization.slug,
      },
      role: context.role,
    });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
