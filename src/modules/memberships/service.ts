import crypto from "crypto";
import { InvitationStatus, OrganizationRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/security/errors";
import {
  inviteMemberSchema,
  type InviteMemberInput,
} from "@/lib/validation/organization";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import { assertFeatureAllowed } from "@/modules/subscriptions/service";

/**
 * Lists active members of an organization. Never exposes password hashes.
 */
export async function listOrganizationMembers(
  actorUserId: string,
  organizationId: string
) {
  await requireOrganizationPermission(
    actorUserId,
    "members:read",
    organizationId
  );

  const memberships = await prisma.membership.findMany({
    where: {
      organizationId,
      isActive: true,
    },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      role: true,
      isActive: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          image: true,
        },
      },
    },
  });

  return memberships;
}

/**
 * Lists invitations for an organization. Never exposes token hashes.
 */
export async function listOrganizationInvitations(
  actorUserId: string,
  organizationId: string
) {
  await requireOrganizationPermission(
    actorUserId,
    "members:invite",
    organizationId
  );

  return prisma.invitation.findMany({
    where: { organizationId },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      createdAt: true,
      invitedBy: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });
}

/**
 * Prepares an organization invitation record (email delivery deferred to a later phase).
 * Enforces `members:invite` permission and subscription `max_members` feature limit.
 */
export async function createOrganizationInvitation(
  actorUserId: string,
  organizationId: string,
  rawInput: InviteMemberInput
) {
  await requireOrganizationPermission(
    actorUserId,
    "members:invite",
    organizationId
  );

  const input = inviteMemberSchema.parse(rawInput);

  const activeMemberCount = await prisma.membership.count({
    where: { organizationId, isActive: true },
  });

  await assertFeatureAllowed(organizationId, "max_members", activeMemberCount);

  const existingMember = await prisma.membership.findFirst({
    where: {
      organizationId,
      isActive: true,
      user: { email: input.email },
    },
    select: { id: true },
  });

  if (existingMember) {
    throw new ConflictError("User is already an active member of this organization.");
  }

  const existingPendingInvite = await prisma.invitation.findFirst({
    where: {
      organizationId,
      email: input.email,
      status: InvitationStatus.PENDING,
      expiresAt: { gt: new Date() },
    },
    select: { id: true },
  });

  if (existingPendingInvite) {
    throw new ConflictError("A pending invitation already exists for this email.");
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invitation = await prisma.invitation.create({
    data: {
      organizationId,
      email: input.email,
      role: input.role,
      tokenHash,
      status: InvitationStatus.PENDING,
      invitedById: actorUserId,
      expiresAt,
    },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      expiresAt: true,
      createdAt: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      actorUserId,
      action: "invitation.created",
      entityType: "Invitation",
      entityId: invitation.id,
      metadata: {
        email: invitation.email,
        role: invitation.role,
      },
    },
  });

  return invitation;
}

/**
 * Updates a member's organization-specific role while protecting the last OWNER.
 */
export async function updateMemberRole(
  actorUserId: string,
  organizationId: string,
  membershipId: string,
  newRole: OrganizationRole
) {
  const actorContext = await requireOrganizationPermission(
    actorUserId,
    "members:update_role",
    organizationId
  );

  const target = await prisma.membership.findUnique({
    where: { id: membershipId },
  });

  if (!target || target.organizationId !== organizationId) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  if (
    target.role === OrganizationRole.OWNER &&
    actorContext.role !== OrganizationRole.OWNER
  ) {
    throw new ForbiddenError("Only an organization OWNER can modify another OWNER.");
  }

  if (
    target.role === OrganizationRole.OWNER &&
    newRole !== OrganizationRole.OWNER
  ) {
    const ownerCount = await prisma.membership.count({
      where: {
        organizationId,
        role: OrganizationRole.OWNER,
        isActive: true,
      },
    });
    if (ownerCount <= 1) {
      throw new AppError(
        "Cannot demote the last remaining OWNER of the organization.",
        400,
        "LAST_OWNER_REQUIRED"
      );
    }
  }

  const updated = await prisma.membership.update({
    where: { id: target.id },
    data: { role: newRole },
    select: {
      id: true,
      role: true,
      userId: true,
      organizationId: true,
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId,
      actorUserId,
      action: "membership.role_updated",
      entityType: "Membership",
      entityId: updated.id,
      metadata: {
        previousRole: target.role,
        newRole,
      },
    },
  });

  return updated;
}
