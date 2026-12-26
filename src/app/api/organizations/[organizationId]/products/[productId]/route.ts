import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import {
  deleteProduct,
  getProductById,
  updateProduct,
} from "@/modules/catalog/products";

interface RouteParams {
  params: Promise<{ organizationId: string; productId: string }>;
}

export async function GET(_request: Request, { params }: RouteParams) {
  try {
    const user = await requireSessionUser();
    const { organizationId, productId } = await params;
    const product = await getProductById(user.id, organizationId, productId);
    return NextResponse.json({ product });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, productId } = await params;
    const body = await request.json();

    const product = await updateProduct(
      user.id,
      organizationId,
      productId,
      body
    );
    return NextResponse.json({ product });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, productId } = await params;
    const result = await deleteProduct(user.id, organizationId, productId);
    return NextResponse.json(result);
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
