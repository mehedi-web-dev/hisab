import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { createCustomer, listCustomers } from "@/modules/parties/customers";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const { searchParams } = new URL(request.url);

    const result = await listCustomers(user.id, organizationId, {
      search: searchParams.get("search") ?? undefined,
      isActive: searchParams.get("isActive") ?? undefined,
      page: searchParams.get("page") ?? undefined,
      limit: searchParams.get("limit") ?? undefined,
    });

    return NextResponse.json(result);
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const body = await request.json();

    const customer = await createCustomer(user.id, organizationId, body);
    return NextResponse.json({ customer }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
