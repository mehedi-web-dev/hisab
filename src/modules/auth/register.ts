import { OrganizationRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ConflictError } from "@/lib/security/errors";
import { hashPassword } from "@/lib/security/password";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { generateUniqueOrganizationSlug } from "@/modules/organizations/slug";
import { initializeFreeSubscription } from "@/modules/subscriptions/service";

export interface RegistrationResult {
  user: {
    id: string;
    name: string | null;
    email: string;
    preferredLocale: string;
    activeOrganizationId: string;
  };
  organization: {
    id: string;
    name: string;
    slug: string;
  };
  membership: {
    id: string;
    role: OrganizationRole;
  };
}

/**
 * Registers a new user atomically inside a database transaction:
 * 1. Creates User (never allows public registration to create Super Admin)
 * 2. Creates Organization with unique slug
 * 3. Creates OWNER Membership
 * 4. Initializes default FREE Subscription
 * 5. Sets activeOrganizationId and writes AuditLog
 */
export async function registerUserWithOrganization(
  rawInput: RegisterInput
): Promise<RegistrationResult> {
  const input = registerSchema.parse(rawInput);

  const existingUser = await prisma.user.findUnique({
    where: { email: input.email },
    select: { id: true },
  });

  if (existingUser) {
    throw new ConflictError("An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    const slug = await generateUniqueOrganizationSlug(tx, input.organizationName);

    const organization = await tx.organization.create({
      data: {
        name: input.organizationName,
        slug,
        locale: input.locale,
      },
    });

    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash,
        isSuperAdmin: false, // Public registration can never create Super Admins
        preferredLocale: input.locale,
        activeOrganizationId: organization.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        preferredLocale: true,
        activeOrganizationId: true,
      },
    });

    const membership = await tx.membership.create({
      data: {
        userId: user.id,
        organizationId: organization.id,
        role: OrganizationRole.OWNER,
        isActive: true,
      },
      select: {
        id: true,
        role: true,
      },
    });

    await initializeFreeSubscription(tx, organization.id);

    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        actorUserId: user.id,
        action: "user.registered",
        entityType: "User",
        entityId: user.id,
        metadata: {
          organizationId: organization.id,
          organizationSlug: organization.slug,
        },
      },
    });

    return {
      user: {
        ...user,
        activeOrganizationId: organization.id,
      },
      organization: {
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
      },
      membership,
    };
  });
}
