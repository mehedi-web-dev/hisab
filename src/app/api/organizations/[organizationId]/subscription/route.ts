import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import {
  getOrganizationSubscription,
  listActivePlans,
} from "@/modules/subscriptions/service";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    await requireOrganizationPermission(
      user.id,
      "subscription:read",
      organizationId
    );

    const [subscription, plans] = await Promise.all([
      getOrganizationSubscription(organizationId),
      listActivePlans(),
    ]);

    return NextResponse.json({ subscription, plans });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
