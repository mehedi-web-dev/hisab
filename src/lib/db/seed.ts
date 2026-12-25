import "dotenv/config";
import mongoose from "mongoose";
import { connectToDatabase } from "./mongodb";
import {
  FeatureLimitModel,
  SubscriptionPlanModel,
} from "./models/subscription.model";
import { PlanCode, toDecimal128 } from "./types";

export interface PlanSeedDefinition {
  code: PlanCode;
  name: string;
  description: string;
  monthlyPrice: string;
  annualPrice: string;
  currency: string;
  sortOrder: number;
  features: Array<{
    featureKey: string;
    limitValue: number | null;
    isEnabled: boolean;
    description: string;
  }>;
}

export const DEFAULT_PLAN_DEFINITIONS: PlanSeedDefinition[] = [
  {
    code: PlanCode.FREE,
    name: "Free",
    description: "Essential foundation for solo founders and small teams.",
    monthlyPrice: "0.00",
    annualPrice: "0.00",
    currency: "USD",
    sortOrder: 1,
    features: [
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
    ],
  },
  {
    code: PlanCode.STARTER,
    name: "Starter",
    description: "Growing businesses needing team collaboration.",
    monthlyPrice: "19.00",
    annualPrice: "190.00",
    currency: "USD",
    sortOrder: 2,
    features: [
      {
        featureKey: "max_members",
        limitValue: 10,
        isEnabled: true,
        description: "Maximum active members per organization",
      },
      {
        featureKey: "max_organizations",
        limitValue: 3,
        isEnabled: true,
        description: "Maximum owned organizations",
      },
      {
        featureKey: "audit_log_retention_days",
        limitValue: 90,
        isEnabled: true,
        description: "Audit log retention window in days",
      },
      {
        featureKey: "multi_currency",
        limitValue: null,
        isEnabled: true,
        description: "Multi-currency accounting support",
      },
    ],
  },
  {
    code: PlanCode.BUSINESS,
    name: "Business",
    description: "Full financial operations for established organizations.",
    monthlyPrice: "49.00",
    annualPrice: "490.00",
    currency: "USD",
    sortOrder: 3,
    features: [
      {
        featureKey: "max_members",
        limitValue: 50,
        isEnabled: true,
        description: "Maximum active members per organization",
      },
      {
        featureKey: "max_organizations",
        limitValue: 10,
        isEnabled: true,
        description: "Maximum owned organizations",
      },
      {
        featureKey: "audit_log_retention_days",
        limitValue: 365,
        isEnabled: true,
        description: "Audit log retention window in days",
      },
      {
        featureKey: "multi_currency",
        limitValue: null,
        isEnabled: true,
        description: "Multi-currency accounting support",
      },
    ],
  },
  {
    code: PlanCode.ENTERPRISE,
    name: "Enterprise",
    description: "Custom scale, unlimited seats, and dedicated governance.",
    monthlyPrice: "149.00",
    annualPrice: "1490.00",
    currency: "USD",
    sortOrder: 4,
    features: [
      {
        featureKey: "max_members",
        limitValue: null,
        isEnabled: true,
        description: "Unlimited active members per organization",
      },
      {
        featureKey: "max_organizations",
        limitValue: null,
        isEnabled: true,
        description: "Unlimited owned organizations",
      },
      {
        featureKey: "audit_log_retention_days",
        limitValue: null,
        isEnabled: true,
        description: "Unlimited audit log retention",
      },
      {
        featureKey: "multi_currency",
        limitValue: null,
        isEnabled: true,
        description: "Multi-currency accounting support",
      },
    ],
  },
];

export async function seedMongoSubscriptionPlans(): Promise<void> {
  await connectToDatabase();

  for (const planDef of DEFAULT_PLAN_DEFINITIONS) {
    const plan = await SubscriptionPlanModel.findOneAndUpdate(
      { code: planDef.code },
      {
        $set: {
          name: planDef.name,
          description: planDef.description,
          monthlyPrice: toDecimal128(planDef.monthlyPrice),
          annualPrice: toDecimal128(planDef.annualPrice),
          currency: planDef.currency,
          sortOrder: planDef.sortOrder,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    for (const feature of planDef.features) {
      await FeatureLimitModel.findOneAndUpdate(
        { planId: plan._id, featureKey: feature.featureKey },
        {
          $set: {
            limitValue: feature.limitValue,
            isEnabled: feature.isEnabled,
            description: feature.description,
          },
        },
        { upsert: true, new: true }
      );
    }
  }
}

async function main() {
  try {
    await seedMongoSubscriptionPlans();
    console.log("Seeded MongoDB subscription plans and feature limits.");
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((err) => {
    console.error("Failed to seed MongoDB:", err);
    process.exit(1);
  });
}
