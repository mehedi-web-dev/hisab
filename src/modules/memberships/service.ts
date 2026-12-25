import crypto from "crypto";
import { connectToDatabase } from "@/lib/db/mongodb";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { InvitationModel } from "@/lib/db/models/invitation.model";
import { MembershipModel } from "@/lib/db/models/membership.model";
import { UserModel } from "@/lib/db/models/user.model";
import { InvitationStatus, OrganizationRole } from "@/lib/db/types";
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

  await connectToDatabase();

  const memberships = await MembershipModel.find({
    organizationId,
    isActive: true,
  })
    .sort({ role: 1, createdAt: 1 })
    .lean();

  const userIds = memberships.map((m) => m.userId);
  const users = await UserModel.find({ _id: { $in: userIds } })
    .select("_id name email image")
    .lean();

  const userMap = new Map(users.map((u) => [u._id, u]));

  return memberships
    .map((m) => {
      const user = userMap.get(m.userId);
      if (!user) return null;
      return {
        id: m._id,
        role: m.role,
        isActive: m.isActive,
        createdAt: m.createdAt,
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          image: user.image,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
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

  await connectToDatabase();

  const invitations = await InvitationModel.find({ organizationId })
    .sort({ createdAt: -1 })
    .select("_id email role status expiresAt createdAt invitedById")
    .lean();

  const inviterIds = [...new Set(invitations.map((i) => i.invitedById))];
  const inviters = await UserModel.find({ _id: { $in: inviterIds } })
    .select("_id name email")
    .lean();
  const inviterMap = new Map(inviters.map((u) => [u._id, u]));

  return invitations.map((inv) => {
    const inviter = inviterMap.get(inv.invitedById);
    return {
      id: inv._id,
      email: inv.email,
      role: inv.role,
      status: inv.status,
      expiresAt: inv.expiresAt,
      createdAt: inv.createdAt,
      invitedBy: inviter
        ? {
            id: inviter._id,
            name: inviter.name,
            email: inviter.email,
          }
        : null,
    };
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
  await connectToDatabase();

  const activeMemberCount = await MembershipModel.countDocuments({
    organizationId,
    isActive: true,
  });

  await assertFeatureAllowed(organizationId, "max_members", activeMemberCount);

  const existingUser = await UserModel.findOne({ email: input.email })
    .select("_id")
    .lean();

  if (existingUser) {
    const existingMember = await MembershipModel.findOne({
      organizationId,
      userId: existingUser._id,
      isActive: true,
    })
      .select("_id")
      .lean();

    if (existingMember) {
      throw new ConflictError(
        "User is already an active member of this organization."
      );
    }
  }

  const existingPendingInvite = await InvitationModel.findOne({
    organizationId,
    email: input.email,
    status: InvitationStatus.PENDING,
    expiresAt: { $gt: new Date() },
  })
    .select("_id")
    .lean();

  if (existingPendingInvite) {
    throw new ConflictError(
      "A pending invitation already exists for this email."
    );
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = crypto.createHash("sha256").update(rawToken).digest("hex");
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  const invitation = await InvitationModel.create({
    organizationId,
    email: input.email,
    role: input.role,
    tokenHash,
    status: InvitationStatus.PENDING,
    invitedById: actorUserId,
    expiresAt,
  });

  await AuditLogModel.create({
    organizationId,
    actorUserId,
    action: "invitation.created",
    entityType: "Invitation",
    entityId: invitation._id,
    metadata: {
      email: invitation.email,
      role: invitation.role,
    },
  });

  return {
    id: invitation._id,
    email: invitation.email,
    role: invitation.role,
    status: invitation.status,
    expiresAt: invitation.expiresAt,
    createdAt: invitation.createdAt,
  };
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

  await connectToDatabase();

  const target = await MembershipModel.findById(membershipId).lean();

  if (!target || target.organizationId !== organizationId) {
    throw new NotFoundError("Membership not found in this organization.");
  }

  if (
    target.role === OrganizationRole.OWNER &&
    actorContext.role !== OrganizationRole.OWNER
  ) {
    throw new ForbiddenError(
      "Only an organization OWNER can modify another OWNER."
    );
  }

  if (
    target.role === OrganizationRole.OWNER &&
    newRole !== OrganizationRole.OWNER
  ) {
    const ownerCount = await MembershipModel.countDocuments({
      organizationId,
      role: OrganizationRole.OWNER,
      isActive: true,
    });
    if (ownerCount <= 1) {
      throw new AppError(
        "Cannot demote the last remaining OWNER of the organization.",
        400,
        "LAST_OWNER_REQUIRED"
      );
    }
  }

  const updated = await MembershipModel.findByIdAndUpdate(
    target._id,
    { $set: { role: newRole } },
    { new: true }
  ).lean();

  await AuditLogModel.create({
    organizationId,
    actorUserId,
    action: "membership.role_updated",
    entityType: "Membership",
    entityId: target._id,
    metadata: {
      previousRole: target.role,
      newRole,
    },
  });

  return {
    id: updated?._id ?? target._id,
    role: updated?.role ?? newRole,
    userId: target.userId,
    organizationId: target.organizationId,
  };
}
