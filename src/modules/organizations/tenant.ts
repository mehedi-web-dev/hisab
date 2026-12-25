import { Organization, OrganizationRole, Membership } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hasPermission, type Permission } from "@/lib/permissions/roles";
import { ForbiddenError, UnauthorizedError } from "@/lib/security/errors";

export interface TenantContext {
  userId: string;
  organization: Organization;
  membership: Membership;
  role: OrganizationRole;
}

/**
 * Resolves and authorizes the active organization for an authenticated user.
 *
 * Security guarantees:
 * - Never trusts a client-supplied `organizationId` without verifying an active Membership.
 * - Rejects cross-tenant access attempts with ForbiddenError.
 * - Falls back to the user's persisted `activeOrganizationId` or earliest active membership
 *   only when no explicit `requestedOrganizationId` is passed.
 */
export async function resolveTenantContext(
  userId: string,
  requestedOrganizationId?: string | null
): Promise<TenantContext> {
  if (!userId) {
    throw new UnauthorizedError("Authentication required");
  }

  if (requestedOrganizationId) {
    const membership = await prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: requestedOrganizationId,
        },
      },
      include: {
        organization: true,
      },
    });

    if (!membership || !membership.isActive) {
      throw new ForbiddenError(
        "Cross-tenant access denied or inactive membership.",
        "CROSS_TENANT_ACCESS_DENIED"
      );
    }

    return {
      userId,
      organization: membership.organization,
      membership,
      role: membership.role,
    };
  }

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { activeOrganizationId: true },
  });

  if (user?.activeOrganizationId) {
    const activeMembership = await prisma.membership.findUnique({
      where: {
        userId_organizationId: {
          userId,
          organizationId: user.activeOrganizationId,
        },
      },
      include: {
        organization: true,
      },
    });

    if (activeMembership?.isActive) {
      return {
        userId,
        organization: activeMembership.organization,
        membership: activeMembership,
        role: activeMembership.role,
      };
    }
  }

  const fallbackMembership = await prisma.membership.findFirst({
    where: {
      userId,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
    include: {
      organization: true,
    },
  });

  if (!fallbackMembership) {
    throw new ForbiddenError(
      "No active organization membership found for this user.",
      "NO_ORGANIZATION_MEMBERSHIP"
    );
  }

  return {
    userId,
    organization: fallbackMembership.organization,
    membership: fallbackMembership,
    role: fallbackMembership.role,
  };
}

/**
 * Resolves tenant context and enforces an optional organization-level permission.
 */
export async function requireOrganizationPermission(
  userId: string,
  permission: Permission,
  requestedOrganizationId?: string | null
): Promise<TenantContext> {
  const context = await resolveTenantContext(userId, requestedOrganizationId);

  if (!hasPermission(context.role, permission)) {
    throw new ForbiddenError(
      `Insufficient role permissions for "${permission}".`,
      "INSUFFICIENT_ROLE_PERMISSION"
    );
  }

  return context;
}
