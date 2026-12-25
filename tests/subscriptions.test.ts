import { describe, expect, it, vi, beforeEach } from "vitest";
import { PlanCode, SubscriptionStatus } from "@prisma/client";
import { PlanLimitError } from "@/lib/security/errors";

const mockPrisma = {
  subscriptionPlan: {
    findUnique: vi.fn(),
    create: vi.fn(),
  },
  subscription: {
    create: vi.fn(),
    findUnique: vi.fn(),
  },
};

vi.mock("@/lib/db/prisma", () => ({
  prisma: mockPrisma,
}));

describe("Subscription Foundation & Feature Limits", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes a default FREE subscription when plan exists", async () => {
    const { initializeFreeSubscription } = await import(
      "@/modules/subscriptions/service"
    );

    mockPrisma.subscriptionPlan.findUnique.mockResolvedValue({
      id: "plan-free",
      code: PlanCode.FREE,
    });
    mockPrisma.subscription.create.mockResolvedValue({
      id: "sub-1",
      organizationId: "org-1",
      planId: "plan-free",
      status: SubscriptionStatus.ACTIVE,
    });

    const sub = await initializeFreeSubscription(mockPrisma as never, "org-1");
    expect(sub.planId).toBe("plan-free");
    expect(sub.status).toBe(SubscriptionStatus.ACTIVE);
  });

  it("allows usage below plan limit and throws PlanLimitError when limit is reached", async () => {
    const { evaluateFeatureAccess, assertFeatureAllowed } = await import(
      "@/modules/subscriptions/service"
    );

    mockPrisma.subscription.findUnique.mockResolvedValue({
      id: "sub-1",
      organizationId: "org-1",
      status: SubscriptionStatus.ACTIVE,
      plan: {
        featureLimits: [
          {
            featureKey: "max_members",
            limitValue: 2,
            isEnabled: true,
          },
        ],
      },
    });

    const underLimit = await evaluateFeatureAccess("org-1", "max_members", 1);
    expect(underLimit.allowed).toBe(true);

    const atLimit = await evaluateFeatureAccess("org-1", "max_members", 2);
    expect(atLimit.allowed).toBe(false);

    await expect(
      assertFeatureAllowed("org-1", "max_members", 2)
    ).rejects.toBeInstanceOf(PlanLimitError);
  });
});
