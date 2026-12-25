import { NextResponse } from "next/server";
import { z } from "zod";
import { requireSessionUser } from "@/lib/auth/session";
import { assertSameOrigin } from "@/lib/security/csrf";
import { toSafeErrorResponse } from "@/lib/security/errors";
import { updateUserPreferredLocale } from "@/modules/users/service";

const localeSchema = z.object({
  locale: z.enum(["en", "bn"]),
});

export async function PATCH(request: Request) {
  try {
    assertSameOrigin(request);
    const user = await requireSessionUser();
    const body = await request.json();
    const { locale } = localeSchema.parse(body);

    const updated = await updateUserPreferredLocale(user.id, locale);
    return NextResponse.json({ user: updated });
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
