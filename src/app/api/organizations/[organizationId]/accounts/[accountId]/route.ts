import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { updateAccount } from "@/modules/accounting/chart-of-accounts";

interface RouteParams {
  params: Promise<{ organizationId: string; accountId: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, accountId } = await params;
    const body = await request.json();

    const account = await updateAccount(
      user.id,
      organizationId,
      accountId,
      body
    );
    return NextResponse.json({ account });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
