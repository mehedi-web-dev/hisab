import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { MembershipModel } from "@/lib/db/models/membership.model";
import { OrganizationModel } from "@/lib/db/models/organization.model";
import { UserModel } from "@/lib/db/models/user.model";
import { OrganizationRole } from "@/lib/db/types";
import { ConflictError } from "@/lib/security/errors";
import { hashPassword } from "@/lib/security/password";
import { registerSchema, type RegisterInput } from "@/lib/validation/auth";
import { generateUniqueOrganizationSlug } from "@/modules/organizations/slug";
import { initializeFreeSubscription } from "@/modules/subscriptions/service";
import { initializeOrganizationChartOfAccounts } from "@/modules/accounting/chart-of-accounts";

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
 * Registers a new user atomically inside a MongoDB multi-document transaction:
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

  await connectToDatabase();

  const existingUser = await UserModel.findOne({ email: input.email })
    .select("_id")
    .lean();

  if (existingUser) {
    throw new ConflictError("An account with this email already exists.");
  }

  const passwordHash = await hashPassword(input.password);

  return runInTransaction(async (session) => {
    const slug = await generateUniqueOrganizationSlug(
      input.organizationName,
      undefined,
      session
    );

    const [organization] = await OrganizationModel.create(
      [
        {
          name: input.organizationName,
          slug,
          locale: input.locale,
        },
      ],
      { session }
    );

    const [user] = await UserModel.create(
      [
        {
          name: input.name,
          email: input.email,
          passwordHash,
          isSuperAdmin: false, // Public registration can never create Super Admins
          preferredLocale: input.locale,
          activeOrganizationId: organization._id,
        },
      ],
      { session }
    );

    const [membership] = await MembershipModel.create(
      [
        {
          userId: user._id,
          organizationId: organization._id,
          role: OrganizationRole.OWNER,
          isActive: true,
        },
      ],
      { session }
    );

    await initializeFreeSubscription(organization._id, session);
    await initializeOrganizationChartOfAccounts(
      organization._id,
      organization.currency,
      organization.fiscalYearStartMonth,
      session
    );

    await AuditLogModel.create(
      [
        {
          organizationId: organization._id,
          actorUserId: user._id,
          action: "user.registered",
          entityType: "User",
          entityId: user._id,
          metadata: {
            organizationId: organization._id,
            organizationSlug: organization.slug,
          },
        },
      ],
      { session }
    );

    return {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        preferredLocale: user.preferredLocale,
        activeOrganizationId: organization._id,
      },
      organization: {
        id: organization._id,
        name: organization.name,
        slug: organization.slug,
      },
      membership: {
        id: membership._id,
        role: membership.role,
      },
    };
  });
}
