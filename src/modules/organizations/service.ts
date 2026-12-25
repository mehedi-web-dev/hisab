import { OrganizationRole } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { ConflictError } from "@/lib/security/errors";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
} from "@/lib/validation/organization";
import { initializeFreeSubscription } from "@/modules/subscriptions/service";
import { generateUniqueOrganizationSlug } from "./slug";
import { requireOrganizationPermission, resolveTenantContext } from "./tenant";

/**
 * Lists all organizations where the user has an active membership.
 */
export async function listUserOrganizations(userId: string) {
  const memberships = await prisma.membership.findMany({
    where: {
      userId,
      isActive: true,
    },
    orderBy: { createdAt: "asc" },
    include: {
      organization: {
        include: {
          subscription: {
            include: {
              plan: {
                select: {
                  code: true,
                  name: true,
                },
              },
            },
          },
        },
      },
    },
  });

  return memberships.map((m) => ({
    id: m.organization.id,
    name: m.organization.name,
    slug: m.organization.slug,
    currency: m.organization.currency,
    fiscalYearStartMonth: m.organization.fiscalYearStartMonth,
    timezone: m.organization.timezone,
    locale: m.organization.locale,
    role: m.role,
    planCode: m.organization.subscription?.plan.code ?? "FREE",
    planName: m.organization.subscription?.plan.name ?? "Free",
    createdAt: m.organization.createdAt,
  }));
}

/**
 * Creates a new organization for an authenticated user inside a transaction:
 * - Organization record with unique slug
 * - OWNER membership
 * - Default FREE subscription
 * - Switches user's activeOrganizationId to the new organization
 * - Writes an AuditLog entry
 */
export async function createOrganizationForUser(
  userId: string,
  rawInput: CreateOrganizationInput
) {
  const input = createOrganizationSchema.parse(rawInput);

  return prisma.$transaction(async (tx) => {
    if (input.slug) {
      const existingSlug = await tx.organization.findUnique({
        where: { slug: input.slug },
        select: { id: true },
      });
      if (existingSlug) {
        throw new ConflictError("Organization slug is already in use.");
      }
    }

    const slug = await generateUniqueOrganizationSlug(
      tx,
      input.name,
      input.slug
    );

    const organization = await tx.organization.create({
      data: {
        name: input.name,
        slug,
        currency: input.currency,
        fiscalYearStartMonth: input.fiscalYearStartMonth,
        timezone: input.timezone,
        locale: input.locale,
      },
    });

    const membership = await tx.membership.create({
      data: {
        userId,
        organizationId: organization.id,
        role: OrganizationRole.OWNER,
        isActive: true,
      },
    });

    const subscription = await initializeFreeSubscription(tx, organization.id);

    await tx.user.update({
      where: { id: userId },
      data: { activeOrganizationId: organization.id },
    });

    await tx.auditLog.create({
      data: {
        organizationId: organization.id,
        actorUserId: userId,
        action: "organization.created",
        entityType: "Organization",
        entityId: organization.id,
        metadata: {
          name: organization.name,
          slug: organization.slug,
        },
      },
    });

    return {
      organization,
      membership,
      subscription,
    };
  });
}

/**
 * Switches the user's active organization after verifying active membership.
 */
export async function switchActiveOrganization(
  userId: string,
  organizationId: string
) {
  const context = await resolveTenantContext(userId, organizationId);

  await prisma.user.update({
    where: { id: userId },
    data: { activeOrganizationId: context.organization.id },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: context.organization.id,
      actorUserId: userId,
      action: "organization.switched",
      entityType: "Organization",
      entityId: context.organization.id,
    },
  });

  return context;
}

/**
 * Updates organization settings after verifying `organization:update` permission.
 */
export async function updateOrganizationSettings(
  userId: string,
  organizationId: string,
  rawInput: UpdateOrganizationInput
) {
  const context = await requireOrganizationPermission(
    userId,
    "organization:update",
    organizationId
  );

  const input = updateOrganizationSchema.parse(rawInput);

  const updated = await prisma.organization.update({
    where: { id: context.organization.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.currency !== undefined ? { currency: input.currency } : {}),
      ...(input.fiscalYearStartMonth !== undefined
        ? { fiscalYearStartMonth: input.fiscalYearStartMonth }
        : {}),
      ...(input.timezone !== undefined ? { timezone: input.timezone } : {}),
      ...(input.locale !== undefined ? { locale: input.locale } : {}),
    },
  });

  await prisma.auditLog.create({
    data: {
      organizationId: updated.id,
      actorUserId: userId,
      action: "organization.updated",
      entityType: "Organization",
      entityId: updated.id,
      metadata: {
        updatedFields: Object.keys(input),
      },
    },
  });

  return updated;
}
