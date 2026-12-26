import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { createCategory, listCategories } from "@/modules/catalog/categories";

interface RouteParams {
  params: Promise<{ organizationId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId } = await params;
    const categories = await listCategories(user.id, organizationId);
    return NextResponse.json({ categories });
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

    const category = await createCategory(user.id, organizationId, body);
    return NextResponse.json({ category }, { status: 201 });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
