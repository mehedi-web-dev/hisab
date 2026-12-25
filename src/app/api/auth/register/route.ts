import { NextResponse } from "next/server";
import { assertSameOrigin } from "@/lib/security/csrf";
import { RateLimitError, toSafeErrorResponse } from "@/lib/security/errors";
import { checkRateLimit, getClientIp } from "@/lib/security/rate-limit";
import { registerUserWithOrganization } from "@/modules/auth/register";

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);

    const ip = getClientIp(request);
    const rateLimit = checkRateLimit(`register:${ip}`, {
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });

    if (!rateLimit.allowed) {
      const retryAfter = Math.max(
        1,
        Math.ceil((rateLimit.resetAt - Date.now()) / 1000)
      );
      throw new RateLimitError(
        retryAfter,
        "Too many registration attempts. Please try again later."
      );
    }

    const body = await request.json();
    const result = await registerUserWithOrganization(body);

    return NextResponse.json(
      {
        user: result.user,
        organization: result.organization,
        membership: result.membership,
      },
      { status: 201 }
    );
  } catch (error) {
    return toSafeErrorResponse(error);
  }
}
