import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import {
  FeatureLimitModel,
  SubscriptionModel,
  SubscriptionPlanModel,
} from "@/lib/db/models/subscription.model";
import {
  BillingCycle,
  PlanCode,
  SubscriptionStatus,
  decimal128ToFixed,
  toDecimal128,
} from "@/lib/db/types";
import { NotFoundError, PlanLimitError } from "@/lib/security/errors";
import type { FeatureAccessResult, SubscriptionSummary } from "./types";

const DEFAULT_FREE_LIMITS = [
  {
    featureKey: "max_members",
    limitValue: 2,
    isEnabled: true,
    description: "Maximum active members per organization",
  },
  {
    featureKey: "max_organizations",
    limitValue: 1,
    isEnabled: true,
    description: "Maximum owned organizations",
  },
  {
    featureKey: "audit_log_retention_days",
    limitValue: 30,
    isEnabled: true,
    description: "Audit log retention window in days",
  },
  {
    featureKey: "multi_currency",
    limitValue: null,
    isEnabled: false,
    description: "Multi-currency accounting support",
  },
];

/**
 * Ensures the FREE subscription plan exists and initializes a default FREE subscription
 * for a newly created organization inside the caller's MongoDB transaction session.
 */
export async function initializeFreeSubscription(
  organizationId: string,
  session?: ClientSession
) {
  await connectToDatabase();

  let freePlan = await SubscriptionPlanModel.findOne({
    code: PlanCode.FREE,
  }).session(session ?? null);

  if (!freePlan) {
    const [createdPlan] = await SubscriptionPlanModel.create(
      [
        {
          code: PlanCode.FREE,
          name: "Free",
          description: "Essential foundation for solo founders and small teams.",
          monthlyPrice: toDecimal128("0.00"),
          annualPrice: toDecimal128("0.00"),
          currency: "USD",
          sortOrder: 1,
          isActive: true,
        },
      ],
      { session }
    );
    freePlan = createdPlan;

    await FeatureLimitModel.create(
      DEFAULT_FREE_LIMITS.map((limit) => ({
        planId: freePlan!._id,
        ...limit,
      })),
      { session, ordered: true }
    );
  }

  const [subscription] = await SubscriptionModel.create(
    [
      {
        organizationId,
        planId: freePlan._id,
        status: SubscriptionStatus.ACTIVE,
        billingCycle: BillingCycle.MONTHLY,
        currentPeriodStart: new Date(),
      },
    ],
    { session }
  );

  return subscription;
}

/**
 * Retrieves an organization's subscription, plan, and feature limits.
 */
export async function getOrganizationSubscription(
  organizationId: string
): Promise<SubscriptionSummary> {
  await connectToDatabase();

  const subscription = await SubscriptionModel.findOne({
    organizationId,
  }).lean();

  if (!subscription) {
    throw new NotFoundError("Organization subscription not found");
  }

  const [plan, featureLimits] = await Promise.all([
    SubscriptionPlanModel.findById(subscription.planId).lean(),
    FeatureLimitModel.find({ planId: subscription.planId })
      .sort({ featureKey: 1 })
      .lean(),
  ]);

  if (!plan) {
    throw new NotFoundError("Subscription plan not found");
  }

  return {
    id: subscription._id,
    organizationId: subscription.organizationId,
    status: subscription.status,
    billingCycle: subscription.billingCycle,
    trialEndsAt: subscription.trialEndsAt,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    plan: {
      id: plan._id,
      code: plan.code,
      name: plan.name,
      description: plan.description,
      monthlyPrice: decimal128ToFixed(plan.monthlyPrice),
      annualPrice: decimal128ToFixed(plan.annualPrice),
      currency: plan.currency,
      featureLimits: featureLimits.map((limit) => ({
        featureKey: limit.featureKey,
        limitValue: limit.limitValue,
        isEnabled: limit.isEnabled,
        description: limit.description,
      })),
    },
  };
}

/**
 * Evaluates whether an organization's subscription allows a feature or usage count.
 */
export async function evaluateFeatureAccess(
  organizationId: string,
  featureKey: string,
  currentUsage?: number
): Promise<FeatureAccessResult> {
  await connectToDatabase();

  const subscription = await SubscriptionModel.findOne({
    organizationId,
  }).lean();

  if (!subscription) {
    throw new NotFoundError("Organization subscription not found");
  }

  const isStatusActive =
    subscription.status === SubscriptionStatus.ACTIVE ||
    subscription.status === SubscriptionStatus.TRIALING;

  if (!isStatusActive) {
    return {
      featureKey,
      allowed: false,
      isEnabled: false,
      limitValue: 0,
      currentUsage,
    };
  }

  const feature = await FeatureLimitModel.findOne({
    planId: subscription.planId,
    featureKey,
  }).lean();

  if (!feature) {
    return {
      featureKey,
      allowed: false,
      isEnabled: false,
      limitValue: 0,
      currentUsage,
    };
  }

  if (!feature.isEnabled) {
    return {
      featureKey,
      allowed: false,
      isEnabled: false,
      limitValue: feature.limitValue,
      currentUsage,
    };
  }

  if (
    feature.limitValue !== null &&
    typeof currentUsage === "number" &&
    currentUsage >= feature.limitValue
  ) {
    return {
      featureKey,
      allowed: false,
      isEnabled: true,
      limitValue: feature.limitValue,
      currentUsage,
    };
  }

  return {
    featureKey,
    allowed: true,
    isEnabled: true,
    limitValue: feature.limitValue,
    currentUsage,
  };
}

/**
 * Asserts feature access and throws PlanLimitError when blocked.
 */
export async function assertFeatureAllowed(
  organizationId: string,
  featureKey: string,
  currentUsage?: number
): Promise<void> {
  const result = await evaluateFeatureAccess(
    organizationId,
    featureKey,
    currentUsage
  );
  if (!result.allowed) {
    throw new PlanLimitError(
      `Plan limit reached or feature disabled for "${featureKey}".`
    );
  }
}

/**
 * Lists all active subscription plans for pricing/upgrade displays.
 */
export async function listActivePlans() {
  await connectToDatabase();

  const plans = await SubscriptionPlanModel.find({ isActive: true })
    .sort({ sortOrder: 1 })
    .lean();

  const planIds = plans.map((p) => p._id);
  const allLimits = await FeatureLimitModel.find({
    planId: { $in: planIds },
  })
    .sort({ featureKey: 1 })
    .lean();

  return plans.map((plan) => ({
    id: plan._id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    monthlyPrice: decimal128ToFixed(plan.monthlyPrice),
    annualPrice: decimal128ToFixed(plan.annualPrice),
    currency: plan.currency,
    featureLimits: allLimits
      .filter((f) => f.planId === plan._id)
      .map((f) => ({
        featureKey: f.featureKey,
        limitValue: f.limitValue,
        isEnabled: f.isEnabled,
        description: f.description,
      })),
  }));
}
