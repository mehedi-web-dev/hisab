import { NextResponse } from "next/server";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { updateProductAccountMappings } from "@/modules/catalog/products";

interface RouteParams {
  params: Promise<{ organizationId: string; productId: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const { organizationId, productId } = await params;
    const body = await request.json();

    const product = await updateProductAccountMappings(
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
