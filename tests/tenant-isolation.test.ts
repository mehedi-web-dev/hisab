import { describe, expect, it, vi, beforeEach } from "vitest";
import { OrganizationRole } from "@prisma/client";
import {
  hasPermission,
  isPlatformSuperAdmin,
  isRoleAtLeast,
} from "@/lib/permissions/roles";
import { ForbiddenError } from "@/lib/security/errors";

const mockTx = {
  organization: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  membership: {
    create: vi.fn(),
  },
  subscriptionPlan: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  subscription: {
    create: vi.fn(),
  },
  user: {
    update: vi.fn(),
  },
  auditLog: {
    create: vi.fn(),
  },
};

const mockPrisma = {
  membership: {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
  },
  user: {
    findUnique: vi.fn(),
  },
  $transaction: vi.fn(async (fn: (tx: typeof mockTx) => Promise<unknown>) =>
    fn(mockTx)
  ),
};

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

describe("Multi-Tenant Isolation & Role-Based Authorization", () => {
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

    mockPrisma.membership.findUnique.mockResolvedValue(null);

    await expect(
      resolveTenantContext("user-1", "other-tenant-org-id")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("rejects inactive memberships during tenant resolution", async () => {
    const { resolveTenantContext } = await import(
      "@/modules/organizations/tenant"
    );

    mockPrisma.membership.findUnique.mockResolvedValue({
      id: "mem-1",
      userId: "user-1",
      organizationId: "org-1",
      role: OrganizationRole.ADMIN,
      isActive: false,
      organization: { id: "org-1", name: "Org 1", slug: "org-1" },
    });

    await expect(
      resolveTenantContext("user-1", "org-1")
    ).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("enforces role permissions before allowing protected organization operations", async () => {
    const { requireOrganizationPermission } = await import(
      "@/modules/organizations/tenant"
    );

    mockPrisma.membership.findUnique.mockResolvedValue({
      id: "mem-viewer",
      userId: "user-1",
      organizationId: "org-1",
      role: OrganizationRole.VIEWER,
      isActive: true,
      organization: { id: "org-1", name: "Org 1", slug: "org-1" },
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

    mockTx.organization.findUnique.mockResolvedValue(null);
    mockTx.organization.create.mockResolvedValue({
      id: "org-new",
      name: "Meghna Ventures",
      slug: "meghna-ventures",
    });
    mockTx.membership.create.mockResolvedValue({
      id: "mem-new",
      role: OrganizationRole.OWNER,
    });
    mockTx.subscriptionPlan.findUnique.mockResolvedValue({
      id: "plan-free",
      code: "FREE",
    });
    mockTx.subscription.create.mockResolvedValue({
      id: "sub-new",
      organizationId: "org-new",
      planId: "plan-free",
    });

    const created = await createOrganizationForUser("user-1", {
      name: "Meghna Ventures",
      currency: "BDT",
      fiscalYearStartMonth: 7,
      timezone: "Asia/Dhaka",
      locale: "en",
    });

    expect(created.organization.id).toBe("org-new");
    expect(created.membership.role).toBe(OrganizationRole.OWNER);
    expect(mockTx.user.update).toHaveBeenCalledWith({
      where: { id: "user-1" },
      data: { activeOrganizationId: "org-new" },
    });
  });
});
