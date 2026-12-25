import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { cashFlowQuerySchema } from "@/lib/validation/accounting";
import { getCashFlowStatement } from "@/modules/accounting/cash-flow";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);
    const parsed = cashFlowQuerySchema.parse({
      startDate: searchParams.get("startDate"),
      endDate: searchParams.get("endDate"),
    });

    const cashFlow = await getCashFlowStatement(user.id, organizationId, {
      startDate: parsed.startDate,
      endDate: parsed.endDate,
    });
    return NextResponse.json({ cashFlow });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
