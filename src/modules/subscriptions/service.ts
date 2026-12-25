import {
  BillingCycle,
  PlanCode,
  Prisma,
  SubscriptionStatus,
} from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { NotFoundError, PlanLimitError } from "@/lib/security/errors";
import type { FeatureAccessResult, SubscriptionSummary } from "./types";

type DbClient = Prisma.TransactionClient | typeof prisma;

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
 * for a newly created organization inside the caller's transaction.
 */
export async function initializeFreeSubscription(
  db: DbClient,
  organizationId: string
) {
  let freePlan = await db.subscriptionPlan.findUnique({
    where: { code: PlanCode.FREE },
  });

  if (!freePlan) {
    freePlan = await db.subscriptionPlan.create({
      data: {
        code: PlanCode.FREE,
        name: "Free",
        description: "Essential foundation for solo founders and small teams.",
        monthlyPrice: "0.00",
        annualPrice: "0.00",
        currency: "USD",
        sortOrder: 1,
        isActive: true,
        featureLimits: {
          create: DEFAULT_FREE_LIMITS,
        },
      },
    });
  }

  return db.subscription.create({
    data: {
      organizationId,
      planId: freePlan.id,
      status: SubscriptionStatus.ACTIVE,
      billingCycle: BillingCycle.MONTHLY,
      currentPeriodStart: new Date(),
    },
    include: {
      plan: {
        include: {
          featureLimits: true,
        },
      },
    },
  });
}

/**
 * Retrieves an organization's subscription, plan, and feature limits.
 */
export async function getOrganizationSubscription(
  organizationId: string
): Promise<SubscriptionSummary> {
  const subscription = await prisma.subscription.findUnique({
    where: { organizationId },
    include: {
      plan: {
        include: {
          featureLimits: {
            orderBy: { featureKey: "asc" },
          },
        },
      },
    },
  });

  if (!subscription) {
    throw new NotFoundError("Organization subscription not found");
  }

  return {
    id: subscription.id,
    organizationId: subscription.organizationId,
    status: subscription.status,
    billingCycle: subscription.billingCycle,
    trialEndsAt: subscription.trialEndsAt,
    currentPeriodStart: subscription.currentPeriodStart,
    currentPeriodEnd: subscription.currentPeriodEnd,
    plan: {
      id: subscription.plan.id,
      code: subscription.plan.code,
      name: subscription.plan.name,
      description: subscription.plan.description,
      monthlyPrice: subscription.plan.monthlyPrice.toFixed(2),
      annualPrice: subscription.plan.annualPrice.toFixed(2),
      currency: subscription.plan.currency,
      featureLimits: subscription.plan.featureLimits.map((limit) => ({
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
  currentUsage?: number,
  db: DbClient = prisma
): Promise<FeatureAccessResult> {
  const subscription = await db.subscription.findUnique({
    where: { organizationId },
    include: {
      plan: {
        include: {
          featureLimits: {
            where: { featureKey },
          },
        },
      },
    },
  });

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

  const feature = subscription.plan.featureLimits[0];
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
  currentUsage?: number,
  db: DbClient = prisma
): Promise<void> {
  const result = await evaluateFeatureAccess(
    organizationId,
    featureKey,
    currentUsage,
    db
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
  const plans = await prisma.subscriptionPlan.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: "asc" },
    include: {
      featureLimits: {
        orderBy: { featureKey: "asc" },
      },
    },
  });

  return plans.map((plan) => ({
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    monthlyPrice: plan.monthlyPrice.toFixed(2),
    annualPrice: plan.annualPrice.toFixed(2),
    currency: plan.currency,
    featureLimits: plan.featureLimits.map((f) => ({
      featureKey: f.featureKey,
      limitValue: f.limitValue,
      isEnabled: f.isEnabled,
      description: f.description,
    })),
  }));
}
