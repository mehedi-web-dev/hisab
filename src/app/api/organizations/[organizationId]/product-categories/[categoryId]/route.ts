import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  deleteCategory,
  getCategoryById,
  updateCategory,
} from "@/modules/catalog/categories";

interface RouteParams {
  params: Promise<{ organizationId: string; categoryId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, categoryId } = await params;
    const category = await getCategoryById(user.id, organizationId, categoryId);
    return NextResponse.json({ category });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, categoryId } = await params;
    const body = await request.json();

    const category = await updateCategory(
      user.id,
      organizationId,
      categoryId,
      body
    );
    return NextResponse.json({ category });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, categoryId } = await params;
    const result = await deleteCategory(user.id, organizationId, categoryId);
    return NextResponse.json(result);
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
