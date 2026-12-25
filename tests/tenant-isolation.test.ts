import { describe, expect, it, vi, beforeEach } from "vitest";
import { OrganizationRole } from "@/lib/db/types";
import {
  hasPermission,
  isPlatformSuperAdmin,
  isRoleAtLeast,
} from "@/lib/permissions/roles";
import { ForbiddenError } from "@/lib/security/errors";

const mockSession = { id: "mongo-session-2" };

const mockMembershipModel = {
  findOne: vi.fn(),
  create: vi.fn(),
};
const mockOrgModel = {
  findById: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
};
const mockUserModel = {
  findById: vi.fn(),
  updateOne: vi.fn(),
};
const mockPlanModel = {
  findOne: vi.fn(),
};
const mockSubModel = {
  create: vi.fn(),
};
const mockAuditLogModel = {
  create: vi.fn(),
};

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
  runInTransaction: vi.fn(async (fn: (session: typeof mockSession) => Promise<unknown>) =>
    fn(mockSession)
  ),
}));

vi.mock("@/lib/db/models/membership.model", () => ({
  MembershipModel: mockMembershipModel,
}));
vi.mock("@/lib/db/models/organization.model", () => ({
  OrganizationModel: mockOrgModel,
}));
vi.mock("@/lib/db/models/user.model", () => ({
  UserModel: mockUserModel,
}));
vi.mock("@/lib/db/models/subscription.model", () => ({
  SubscriptionPlanModel: mockPlanModel,
  SubscriptionModel: mockSubModel,
  FeatureLimitModel: { create: vi.fn() },
}));
vi.mock("@/lib/db/models/audit-log.model", () => ({
  AuditLogModel: mockAuditLogModel,
}));
vi.mock("@/modules/accounting/chart-of-accounts", () => ({
  initializeOrganizationChartOfAccounts: vi.fn(async () => undefined),
}));

describe("Multi-Tenant Isolation & Role-Based Authorization (MongoDB)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("enforces organization role permissions and separates Super Admin", () => {
    expect(hasPermission(OrganizationRole.OWNER, "organization:delete")).toBe(
      true
    );
    expect(hasPermission(OrganizationRole.ADMIN, "organization:delete")).toBe(
      false
    );
    expect(hasPermission(OrganizationRole.ADMIN, "members:invite")).toBe(true);
    expect(hasPermission(OrganizationRole.ACCOUNTANT, "accounting:approve")).toBe(
      true
    );
    expect(hasPermission(OrganizationRole.STAFF, "accounting:approve")).toBe(
      false
    );
    expect(hasPermission(OrganizationRole.VIEWER, "accounting:write")).toBe(
      false
    );

    expect(isRoleAtLeast(OrganizationRole.ADMIN, OrganizationRole.STAFF)).toBe(
      true
    );
    expect(isRoleAtLeast(OrganizationRole.VIEWER, OrganizationRole.STAFF)).toBe(
      false
    );

    expect(isPlatformSuperAdmin({ isSuperAdmin: true })).toBe(true);
    expect(isPlatformSuperAdmin({ isSuperAdmin: false })).toBe(false);
  });

  it("prevents cross-tenant access when client supplies an unauthorized organizationId", async () => {
    const { resolveTenantContext } = await import(
      "@/modules/organizations/tenant"
    );

    mockMembershipModel.findOne.mockReturnValue({
      lean: async () => null,
    });

    await expect(
      resolveTenantContext("user-1", "other-tenant-org-id")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects inactive memberships during tenant resolution", async () => {
    const { resolveTenantContext } = await import(
      "@/modules/organizations/tenant"
    );

    mockMembershipModel.findOne.mockReturnValue({
      lean: async () => ({
        _id: "mem-1",
        userId: "user-1",
        organizationId: "org-1",
        role: OrganizationRole.ADMIN,
        isActive: false,
      }),
    });

    await expect(
      resolveTenantContext("user-1", "org-1")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("enforces role permissions before allowing protected organization operations", async () => {
    const { requireOrganizationPermission } = await import(
      "@/modules/organizations/tenant"
    );

    mockMembershipModel.findOne.mockReturnValue({
      lean: async () => ({
        _id: "mem-viewer",
        userId: "user-1",
        organizationId: "org-1",
        role: OrganizationRole.VIEWER,
        isActive: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });
    mockOrgModel.findById.mockReturnValue({
      lean: async () => ({
        _id: "org-1",
        name: "Org 1",
        slug: "org-1",
        currency: "BDT",
        fiscalYearStartMonth: 7,
        timezone: "Asia/Dhaka",
        locale: "en",
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });

    await expect(
      requireOrganizationPermission("user-1", "organization:update", "org-1")
    ).rejects.toBeInstanceOf(ForbiddenError);

    const allowed = await requireOrganizationPermission(
      "user-1",
      "organization:read",
      "org-1"
    );
    expect(allowed.organization.id).toBe("org-1");
  });

  it("creates an organization with OWNER membership and FREE subscription", async () => {
    const { createOrganizationForUser } = await import(
      "@/modules/organizations/service"
    );

    mockOrgModel.findOne.mockReturnValue({
      select: () => ({
        session: () => ({
          lean: async () => null,
        }),
      }),
    });
    mockOrgModel.create.mockResolvedValue([
      {
        _id: "org-new",
        name: "Meghna Ventures",
        slug: "meghna-ventures",
        currency: "BDT",
        fiscalYearStartMonth: 7,
        timezone: "Asia/Dhaka",
        locale: "en",
      },
    ]);
    mockMembershipModel.create.mockResolvedValue([
      {
        _id: "mem-new",
        role: OrganizationRole.OWNER,
      },
    ]);
    mockPlanModel.findOne.mockReturnValue({
      session: async () => ({ _id: "plan-free", code: "FREE" }),
    });
    mockSubModel.create.mockResolvedValue([
      {
        _id: "sub-new",
        organizationId: "org-new",
        planId: "plan-free",
      },
    ]);

    const created = await createOrganizationForUser("user-1", {
      name: "Meghna Ventures",
      currency: "BDT",
      fiscalYearStartMonth: 7,
      timezone: "Asia/Dhaka",
      locale: "en",
    });

    expect(created.organization.id).toBe("org-new");
    expect(created.membership.role).toBe(OrganizationRole.OWNER);
    expect(mockUserModel.updateOne).toHaveBeenCalledWith(
      { _id: "user-1" },
      { $set: { activeOrganizationId: "org-new" } },
      { session: mockSession }
    );
  });
});
