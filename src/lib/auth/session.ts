import { auth } from "./auth";
import { prisma } from "@/lib/db/prisma";
import { isPlatformSuperAdmin } from "@/lib/permissions/roles";
import { ForbiddenError, UnauthorizedError } from "@/lib/security/errors";

export interface AuthenticatedUser {
  id: string;
  name: string | null;
  email: string;
  isSuperAdmin: boolean;
  preferredLocale: string;
  activeOrganizationId: string | null;
}

/**
 * Resolves the authenticated user from the server session.
 * Throws UnauthorizedError if unauthenticated.
 */
export async function requireSessionUser(): Promise<AuthenticatedUser> {
  const session = await auth();
  if (!session?.user?.id || !session.user.email) {
    throw new UnauthorizedError("Authentication required");
  }

  return {
    id: session.user.id,
    name: session.user.name ?? null,
    email: session.user.email,
    isSuperAdmin: Boolean(session.user.isSuperAdmin),
    preferredLocale: session.user.preferredLocale ?? "en",
    activeOrganizationId: session.user.activeOrganizationId ?? null,
  };
}

/**
 * Requires platform-level Super Admin privileges, verified against the database.
 */
export async function requireSuperAdmin(): Promise<AuthenticatedUser> {
  const sessionUser = await requireSessionUser();
  if (!isPlatformSuperAdmin(sessionUser)) {
    throw new ForbiddenError("Super Admin access required");
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: sessionUser.id },
    select: { isSuperAdmin: true },
  });

  if (!dbUser?.isSuperAdmin) {
    throw new ForbiddenError("Super Admin access required");
  }

  return sessionUser;
}
