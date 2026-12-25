import { connectToDatabase } from "@/lib/db/mongodb";
import { MembershipModel } from "@/lib/db/models/membership.model";
import { OrganizationModel } from "@/lib/db/models/organization.model";
import { UserModel } from "@/lib/db/models/user.model";
import type { OrganizationRole } from "@/lib/db/types";
import { hasPermission, type Permission } from "@/lib/permissions/roles";
import { ForbiddenError, UnauthorizedError } from "@/lib/security/errors";

export interface TenantOrganization {
  id: string;
  name: string;
  slug: string;
  currency: string;
  fiscalYearStartMonth: number;
  timezone: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantMembership {
  id: string;
  userId: string;
  organizationId: string;
  role: OrganizationRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface TenantContext {
  userId: string;
  organization: TenantOrganization;
  membership: TenantMembership;
  role: OrganizationRole;
}

function mapOrganization(doc: {
  _id: string;
  name: string;
  slug: string;
  currency: string;
  fiscalYearStartMonth: number;
  timezone: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}): TenantOrganization {
  return {
    id: doc._id,
    name: doc.name,
    slug: doc.slug,
    currency: doc.currency,
    fiscalYearStartMonth: doc.fiscalYearStartMonth,
    timezone: doc.timezone,
    locale: doc.locale,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function mapMembership(doc: {
  _id: string;
  userId: string;
  organizationId: string;
  role: OrganizationRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): TenantMembership {
  return {
    id: doc._id,
    userId: doc.userId,
    organizationId: doc.organizationId,
    role: doc.role,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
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

  await connectToDatabase();

  if (requestedOrganizationId) {
    const membership = await MembershipModel.findOne({
      userId,
      organizationId: requestedOrganizationId,
    }).lean();

    if (!membership || !membership.isActive) {
      throw new ForbiddenError(
        "Cross-tenant access denied or inactive membership.",
        "CROSS_TENANT_ACCESS_DENIED"
      );
    }

    const organization = await OrganizationModel.findById(
      membership.organizationId
    ).lean();

    if (!organization) {
      throw new ForbiddenError(
        "Organization not found.",
        "CROSS_TENANT_ACCESS_DENIED"
      );
    }

    return {
      userId,
      organization: mapOrganization(organization),
      membership: mapMembership(membership),
      role: membership.role,
    };
  }

  const user = await UserModel.findById(userId)
    .select("activeOrganizationId")
    .lean();

  if (user?.activeOrganizationId) {
    const activeMembership = await MembershipModel.findOne({
      userId,
      organizationId: user.activeOrganizationId,
    }).lean();

    if (activeMembership?.isActive) {
      const organization = await OrganizationModel.findById(
        activeMembership.organizationId
      ).lean();

      if (organization) {
        return {
          userId,
          organization: mapOrganization(organization),
          membership: mapMembership(activeMembership),
          role: activeMembership.role,
        };
      }
    }
  }

  const fallbackMembership = await MembershipModel.findOne({
    userId,
    isActive: true,
  })
    .sort({ createdAt: 1 })
    .lean();

  if (!fallbackMembership) {
    throw new ForbiddenError(
      "No active organization membership found for this user.",
      "NO_ORGANIZATION_MEMBERSHIP"
    );
  }

  const fallbackOrg = await OrganizationModel.findById(
    fallbackMembership.organizationId
  ).lean();

  if (!fallbackOrg) {
    throw new ForbiddenError(
      "No active organization membership found for this user.",
      "NO_ORGANIZATION_MEMBERSHIP"
    );
  }

  return {
    userId,
    organization: mapOrganization(fallbackOrg),
    membership: mapMembership(fallbackMembership),
    role: fallbackMembership.role,
  };
}

/**
 * Resolves tenant context and enforces an organization-level permission.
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
