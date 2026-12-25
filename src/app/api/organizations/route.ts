import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  createOrganizationForUser,
  listUserOrganizations,
} from "@/modules/organizations/service";

export async function GET() {
  try {
    const user = await requireSessionUser();
    const organizations = await listUserOrganizations(user.id);
    return NextResponse.json({ organizations });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const body = await request.json();
    const result = await createOrganizationForUser(user.id, body);

    return NextResponse.json(
      {
        organization: result.organization,
        membership: {
          id: result.membership.id,
          role: result.membership.role,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
