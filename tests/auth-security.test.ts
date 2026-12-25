import { describe, expect, it, vi, beforeEach } from "vitest";
import { OrganizationRole } from "@prisma/client";
import { hashPassword, verifyPassword } from "@/lib/security/password";
import { checkRateLimit, resetRateLimit } from "@/lib/security/rate-limit";
import { loginSchema, registerSchema } from "@/lib/validation/auth";
import { ConflictError } from "@/lib/security/errors";

const mockTx = {
  organization: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  user: {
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
  auditLog: {
    create: vi.fn(),
  },
};

const mockPrisma = {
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

describe("Authentication & Password Security", () => {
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

  it("registers a user, organization, OWNER membership, and FREE subscription atomically without allowing Super Admin", async () => {
    const { registerUserWithOrganization } = await import(
      "@/modules/auth/register"
    );

    mockPrisma.user.findUnique.mockResolvedValue(null);
    mockTx.organization.findUnique.mockResolvedValue(null);
    mockTx.organization.create.mockResolvedValue({
      id: "org-1",
      name: "Padma Trading",
      slug: "padma-trading",
    });
    mockTx.user.create.mockResolvedValue({
      id: "user-1",
      name: "Tariqul Islam",
      email: "tariq@hisab.app",
      preferredLocale: "en",
      activeOrganizationId: "org-1",
    });
    mockTx.membership.create.mockResolvedValue({
      id: "mem-1",
      role: OrganizationRole.OWNER,
    });
    mockTx.subscriptionPlan.findUnique.mockResolvedValue({
      id: "plan-free",
      code: "FREE",
    });
    mockTx.subscription.create.mockResolvedValue({
      id: "sub-1",
      organizationId: "org-1",
      planId: "plan-free",
    });

    const result = await registerUserWithOrganization({
      name: "Tariqul Islam",
      email: "tariq@hisab.app",
      password: "Password1",
      organizationName: "Padma Trading",
      locale: "en",
    });

    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(mockTx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isSuperAdmin: false,
        }),
      })
    );
    expect(result.membership.role).toBe(OrganizationRole.OWNER);
    expect(result.organization.slug).toBe("padma-trading");
    expect(mockTx.subscription.create).toHaveBeenCalledTimes(1);
  });

  it("rejects duplicate email registration with ConflictError", async () => {
    const { registerUserWithOrganization } = await import(
      "@/modules/auth/register"
    );
    mockPrisma.user.findUnique.mockResolvedValue({ id: "existing-user" });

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
