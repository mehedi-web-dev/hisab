import { ForbiddenError } from "./errors";

/**
 * Verifies same-origin for state-changing API requests (POST, PATCH, PUT, DELETE)
 * as defense-in-depth CSRF protection alongside SameSite session cookies.
 */
export function assertSameOrigin(request: Request): void {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") {
    return;
  }

  const origin = request.headers.get("origin");
  const host =
    request.headers.get("x-forwarded-host") ?? request.headers.get("host");

  if (!origin || !host) {
    // Allow non-browser server-to-server calls without Origin header only if no Origin is present,
    // while rejecting mismatched Origin headers.
    if (origin && !host) {
      throw new ForbiddenError("Invalid request origin", "CSRF_REJECTED");
    }
    return;
  }

  try {
    const originHost = new URL(origin).host;
    if (originHost !== host) {
      throw new ForbiddenError("Cross-origin request rejected", "CSRF_REJECTED");
    }
  } catch (err) {
    if (err instanceof ForbiddenError) {
      throw err;
    }
    throw new ForbiddenError("Malformed request origin", "CSRF_REJECTED");
  }
}
