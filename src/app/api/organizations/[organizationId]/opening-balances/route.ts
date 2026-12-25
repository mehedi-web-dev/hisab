import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { postOpeningBalances } from "@/modules/accounting/opening-balances";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const body = await request.json();

    const result = await postOpeningBalances(user.id, organizationId, body);
    return NextResponse.json({ openingBalance: result }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
