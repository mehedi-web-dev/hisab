import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  createOrganizationInvitation,
  listOrganizationInvitations,
  listOrganizationMembers,
} from "@/modules/memberships/service";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const members = await listOrganizationMembers(user.id, organizationId);

    let invitations: Awaited<ReturnType<typeof listOrganizationInvitations>> = [];
    try {
      invitations = await listOrganizationInvitations(user.id, organizationId);
    } catch {
      // Non-admin roles can view members without viewing pending invitations
    }

    return NextResponse.json({ members, invitations });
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

    const invitation = await createOrganizationInvitation(
      user.id,
      organizationId,
      body
    );

    return NextResponse.json({ invitation }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
