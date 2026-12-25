import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getGeneralLedger } from "@/modules/accounting/reports";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const accountId = searchParams.get("accountId") ?? undefined;
    const fromParam = searchParams.get("fromDate");
    const toParam = searchParams.get("toDate");

    const ledger = await getGeneralLedger(user.id, organizationId, {
      accountId,
      fromDate: fromParam ? new Date(fromParam) : undefined,
      toDate: toParam ? new Date(toParam) : undefined,
    });

    return NextResponse.json({ ledger });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
