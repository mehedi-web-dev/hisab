import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { incomeStatementQuerySchema } from "@/lib/validation/accounting";
import { getIncomeStatement } from "@/modules/accounting/financial-statements";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const parsed = incomeStatementQuerySchema.parse({
      startDate: searchParams.get("startDate"),
      endDate: searchParams.get("endDate"),
      comparePrevious: searchParams.get("comparePrevious") ?? undefined,
    });

    const incomeStatement = await getIncomeStatement(user.id, organizationId, {
      startDate: parsed.startDate,
      endDate: parsed.endDate,
      comparePrevious: parsed.comparePrevious,
    });
    return NextResponse.json({ incomeStatement });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
