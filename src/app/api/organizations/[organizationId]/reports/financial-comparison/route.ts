import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { financialComparisonQuerySchema } from "@/lib/validation/accounting";
import { getFinancialComparison } from "@/modules/accounting/financial-comparison";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const parsed = financialComparisonQuerySchema.parse({
      startDate: searchParams.get("startDate"),
      endDate: searchParams.get("endDate"),
      compareStartDate: searchParams.get("compareStartDate") ?? undefined,
      compareEndDate: searchParams.get("compareEndDate") ?? undefined,
    });

    const comparison = await getFinancialComparison(
      user.id,
      organizationId,
      parsed
    );
    return NextResponse.json({ comparison });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
