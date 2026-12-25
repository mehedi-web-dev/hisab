import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { MembershipModel } from "@/lib/db/models/membership.model";
import { OrganizationModel } from "@/lib/db/models/organization.model";
import {
  SubscriptionModel,
  SubscriptionPlanModel,
} from "@/lib/db/models/subscription.model";
import { UserModel } from "@/lib/db/models/user.model";
import { OrganizationRole, PlanCode } from "@/lib/db/types";
import { ConflictError } from "@/lib/security/errors";
import {
  createOrganizationSchema,
  updateOrganizationSchema,
  type CreateOrganizationInput,
  type UpdateOrganizationInput,
} from "@/lib/validation/organization";
import { initializeFreeSubscription } from "@/modules/subscriptions/service";
import { initializeOrganizationChartOfAccounts } from "@/modules/accounting/chart-of-accounts";
import { generateUniqueOrganizationSlug } from "./slug";
import { requireOrganizationPermission, resolveTenantContext } from "./tenant";

/**
 * Lists all organizations where the user has an active membership.
 */
export async function listUserOrganizations(userId: string) {
  await connectToDatabase();

  const memberships = await MembershipModel.find({
    userId,
    isActive: true,
  })
    .sort({ createdAt: 1 })
    .lean();

  if (memberships.length === 0) {
    return [];
  }

  const orgIds = memberships.map((m) => m.organizationId);
  const [organizations, subscriptions, plans] = await Promise.all([
    OrganizationModel.find({ _id: { $in: orgIds } }).lean(),
    SubscriptionModel.find({ organizationId: { $in: orgIds } }).lean(),
    SubscriptionPlanModel.find({}).lean(),
  ]);

  const orgMap = new Map(organizations.map((o) => [o._id, o]));
  const subMap = new Map(subscriptions.map((s) => [s.organizationId, s]));
  const planMap = new Map(plans.map((p) => [p._id, p]));

  return memberships
    .map((m) => {
      const org = orgMap.get(m.organizationId);
      if (!org) return null;
      const sub = subMap.get(org._id);
      const plan = sub ? planMap.get(sub.planId) : undefined;

      return {
        id: org._id,
        name: org.name,
        slug: org.slug,
        currency: org.currency,
        fiscalYearStartMonth: org.fiscalYearStartMonth,
        timezone: org.timezone,
        locale: org.locale,
        role: m.role,
        planCode: plan?.code ?? PlanCode.FREE,
        planName: plan?.name ?? "Free",
        createdAt: org.createdAt,
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
}

/**
 * Creates a new organization for an authenticated user inside a MongoDB transaction:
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

  return runInTransaction(async (session) => {
    if (input.slug) {
      const existingSlug = await OrganizationModel.findOne({ slug: input.slug })
        .select("_id")
        .session(session)
        .lean();
      if (existingSlug) {
        throw new ConflictError("Organization slug is already in use.");
      }
    }

    const slug = await generateUniqueOrganizationSlug(
      input.name,
      input.slug,
      session
    );

    const [organization] = await OrganizationModel.create(
      [
        {
          name: input.name,
          slug,
          currency: input.currency,
          fiscalYearStartMonth: input.fiscalYearStartMonth,
          timezone: input.timezone,
          locale: input.locale,
        },
      ],
      { session }
    );

    const [membership] = await MembershipModel.create(
      [
        {
          userId,
          organizationId: organization._id,
          role: OrganizationRole.OWNER,
          isActive: true,
        },
      ],
      { session }
    );

    const subscription = await initializeFreeSubscription(
      organization._id,
      session
    );

    await initializeOrganizationChartOfAccounts(
      organization._id,
      organization.currency,
      organization.fiscalYearStartMonth,
      session
    );

    await UserModel.updateOne(
      { _id: userId },
      { $set: { activeOrganizationId: organization._id } },
      { session }
    );

    await AuditLogModel.create(
      [
        {
          organizationId: organization._id,
          actorUserId: userId,
          action: "organization.created",
          entityType: "Organization",
          entityId: organization._id,
          metadata: {
            name: organization.name,
            slug: organization.slug,
          },
        },
      ],
      { session }
    );

    return {
      organization: {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
        currency: organization.currency,
        fiscalYearStartMonth: organization.fiscalYearStartMonth,
        timezone: organization.timezone,
        locale: organization.locale,
      },
      membership: {
        id: membership._id,
        role: membership.role,
      },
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

  await UserModel.updateOne(
    { _id: userId },
    { $set: { activeOrganizationId: context.organization.id } }
  );

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "organization.switched",
    entityType: "Organization",
    entityId: context.organization.id,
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

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.currency !== undefined) updates.currency = input.currency;
  if (input.fiscalYearStartMonth !== undefined) {
    updates.fiscalYearStartMonth = input.fiscalYearStartMonth;
  }
  if (input.timezone !== undefined) updates.timezone = input.timezone;
  if (input.locale !== undefined) updates.locale = input.locale;

  const updated = await OrganizationModel.findByIdAndUpdate(
    context.organization.id,
    { $set: updates },
    { new: true }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "organization.updated",
    entityType: "Organization",
    entityId: context.organization.id,
    metadata: {
      updatedFields: Object.keys(input),
    },
  });

  return updated
    ? {
        id: updated._id,
        name: updated.name,
        slug: updated.slug,
        currency: updated.currency,
        fiscalYearStartMonth: updated.fiscalYearStartMonth,
        timezone: updated.timezone,
        locale: updated.locale,
      }
    : null;
}
