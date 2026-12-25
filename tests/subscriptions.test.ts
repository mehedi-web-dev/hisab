import { describe, expect, it, vi, beforeEach } from "vitest";
import { PlanCode, SubscriptionStatus } from "@/lib/db/types";
import { PlanLimitError } from "@/lib/security/errors";

const mockPlanModel = {
  findOne: vi.fn(),
  create: vi.fn(),
};
const mockSubModel = {
  create: vi.fn(),
  findOne: vi.fn(),
};
const mockFeatureLimitModel = {
  findOne: vi.fn(),
  create: vi.fn(),
};

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
}));

vi.mock("@/lib/db/models/subscription.model", () => ({
  SubscriptionPlanModel: mockPlanModel,
  SubscriptionModel: mockSubModel,
  FeatureLimitModel: mockFeatureLimitModel,
}));

describe("Subscription Foundation & Feature Limits (MongoDB)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("initializes a default FREE subscription when plan exists", async () => {
    const { initializeFreeSubscription } = await import(
      "@/modules/subscriptions/service"
    );

    mockPlanModel.findOne.mockReturnValue({
      session: async () => ({
        _id: "plan-free",
        code: PlanCode.FREE,
      }),
    });
    mockSubModel.create.mockResolvedValue([
      {
        _id: "sub-1",
        organizationId: "org-1",
        planId: "plan-free",
        status: SubscriptionStatus.ACTIVE,
      },
    ]);

    const sub = await initializeFreeSubscription("org-1");
    expect(sub.planId).toBe("plan-free");
    expect(sub.status).toBe(SubscriptionStatus.ACTIVE);
  });

  it("allows usage below plan limit and throws PlanLimitError when limit is reached", async () => {
    const { evaluateFeatureAccess, assertFeatureAllowed } = await import(
      "@/modules/subscriptions/service"
    );

    mockSubModel.findOne.mockReturnValue({
      lean: async () => ({
        _id: "sub-1",
        organizationId: "org-1",
        planId: "plan-free",
        status: SubscriptionStatus.ACTIVE,
      }),
    });
    mockFeatureLimitModel.findOne.mockReturnValue({
      lean: async () => ({
        featureKey: "max_members",
        limitValue: 2,
        isEnabled: true,
      }),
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
