import { describe, expect, it, vi, beforeEach } from "vitest";
import { OrganizationRole } from "@/lib/db/types";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { checkRateLimit, resetRateLimit } from "@/lib/security/rate-limit";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import { ConflictError } from "@/lib/security/errors";

const mockSession = { id: "mongo-session-1" };

const mockUserModel = {
  findOne: vi.fn(),
  create: vi.fn(),
};
const mockOrgModel = {
  findOne: vi.fn(),
  create: vi.fn(),
};
const mockMembershipModel = {
  create: vi.fn(),
};
const mockPlanModel = {
  findOne: vi.fn(),
  create: vi.fn(),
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

vi.mock("@/lib/db/models/user.model", () => ({ UserModel: mockUserModel }));
vi.mock("@/lib/db/models/organization.model", () => ({
  OrganizationModel: mockOrgModel,
}));
vi.mock("@/lib/db/models/membership.model", () => ({
  MembershipModel: mockMembershipModel,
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

function chainLean(value: unknown) {
  return {
    select: () => ({
      lean: async () => value,
      session: () => ({
        lean: async () => value,
      }),
    }),
    session: () => Promise.resolve(value),
  };
}

describe("Authentication & Password Security (MongoDB)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    resetRateLimit();
  });

  it("hashes passwords with bcryptjs and verifies matching vs non-matching passwords", async () => {
    const raw = "StrongPass123";
    const hash = await hashPassword(raw);

    expect(hash).not.toBe(raw);
    expect(hash.startsWith("$2")).toBe(true);
    await expect(verifyPassword(raw, hash)).resolves.toBe(true);
    await expect(verifyPassword("WrongPass123", hash)).resolves.toBe(false);
    await expect(verifyPassword("", hash)).resolves.toBe(false);
  });

  it("validates login and registration inputs strictly", () => {
    expect(
      loginSchema.safeParse({ email: "user@example.com", password: "secret" })
        .success
    ).toBe(true);
    expect(
      loginSchema.safeParse({ email: "not-an-email", password: "" }).success
    ).toBe(false);

    expect(
      registerSchema.safeParse({
        name: "Tariqul Islam",
        email: "tariq@hisab.app",
        password: "Password1",
        organizationName: "Padma Trading",
        locale: "bn",
      }).success
    ).toBe(true);

    expect(
      registerSchema.safeParse({
        name: "A",
        email: "tariq@hisab.app",
        password: "short",
        organizationName: "X",
      }).success
    ).toBe(false);
  });

  it("enforces rate limiting on authentication attempts", () => {
    const key = "login:127.0.0.1:user@example.com";
    for (let i = 0; i < 3; i += 1) {
      const res = checkRateLimit(key, { limit: 3, windowMs: 60_000 });
      expect(res.allowed).toBe(true);
    }
    const blocked = checkRateLimit(key, { limit: 3, windowMs: 60_000 });
    expect(blocked.allowed).toBe(false);
    expect(blocked.remaining).toBe(0);
  });

  it("registers a user, organization, OWNER membership, and FREE subscription inside a MongoDB transaction", async () => {
    const { registerUserWithOrganization } = await import(
      "@/modules/auth/register"
    );

    mockUserModel.findOne.mockReturnValue(chainLean(null));
    mockOrgModel.findOne.mockReturnValue(chainLean(null));
    mockOrgModel.create.mockResolvedValue([
      {
        _id: "org-1",
        name: "Padma Trading",
        slug: "padma-trading",
      },
    ]);
    mockUserModel.create.mockResolvedValue([
      {
        _id: "user-1",
        name: "Tariqul Islam",
        email: "tariq@hisab.app",
        preferredLocale: "en",
        activeOrganizationId: "org-1",
      },
    ]);
    mockMembershipModel.create.mockResolvedValue([
      {
        _id: "mem-1",
        role: OrganizationRole.OWNER,
      },
    ]);
    mockPlanModel.findOne.mockReturnValue({
      session: async () => ({ _id: "plan-free", code: "FREE" }),
    });
    mockSubModel.create.mockResolvedValue([
      {
        _id: "sub-1",
        organizationId: "org-1",
        planId: "plan-free",
      },
    ]);

    const result = await registerUserWithOrganization({
      name: "Tariqul Islam",
      email: "tariq@hisab.app",
      password: "Password1",
      organizationName: "Padma Trading",
      locale: "en",
    });

    expect(mockUserModel.create).toHaveBeenCalledWith(
      [
        expect.objectContaining({
          isSuperAdmin: false,
        }),
      ],
      { session: mockSession }
    );
    expect(result.membership.role).toBe(OrganizationRole.OWNER);
    expect(result.organization.slug).toBe("padma-trading");
    expect(mockSubModel.create).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicate email registration with ConflictError", async () => {
    const { registerUserWithOrganization } = await import(
      "@/modules/auth/register"
    );
    mockUserModel.findOne.mockReturnValue(chainLean({ _id: "existing-user" }));

    await expect(
      registerUserWithOrganization({
        name: "Tariqul Islam",
        email: "tariq@hisab.app",
        password: "Password1",
        organizationName: "Padma Trading",
        locale: "en",
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
