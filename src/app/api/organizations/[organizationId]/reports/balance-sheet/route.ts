import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { balanceSheetQuerySchema } from "@/lib/validation/accounting";
import { getBalanceSheet } from "@/modules/accounting/financial-statements";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const parsed = balanceSheetQuerySchema.parse({
      asOfDate: searchParams.get("asOfDate") ?? undefined,
    });

    const balanceSheet = await getBalanceSheet(
      user.id,
      organizationId,
      parsed.asOfDate ?? new Date()
    );
    return NextResponse.json({ balanceSheet });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
