import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { getTrialBalance } from "@/modules/accounting/reports";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const asOfParam = searchParams.get("asOfDate");

    const trialBalance = await getTrialBalance(
      user.id,
      organizationId,
      asOfParam ? new Date(asOfParam) : new Date()
    );

    return NextResponse.json({ trialBalance });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
