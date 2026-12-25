import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { reopenFiscalPeriod } from "@/modules/accounting/fiscal-periods";

interface RouteParams {
  params: Promise<{ organizationId: string; periodId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, periodId } = await params;

    const period = await reopenFiscalPeriod(user.id, organizationId, periodId);
    return NextResponse.json({ period });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
