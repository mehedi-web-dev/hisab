import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import {
  BillingCycle,
  PlanCode,
  SubscriptionStatus,
} from "@/lib/db/types";

export interface ISubscriptionPlan {
  _id: string;
  code: PlanCode;
  name: string;
  description: string | null;
  monthlyPrice: mongoose.Types.Decimal128;
  annualPrice: mongoose.Types.Decimal128;
  currency: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    code: {
      type: String,
      enum: Object.values(PlanCode),
      required: true,
      unique: true,
    },
    name: { type: String, required: true },
    description: { type: String, default: null },
    monthlyPrice: { type: Schema.Types.Decimal128, required: true },
    annualPrice: { type: Schema.Types.Decimal128, required: true },
    currency: { type: String, default: "USD" },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  {
    collection: "subscription_plans",
    timestamps: true,
  }
);

export const SubscriptionPlanModel: Model<ISubscriptionPlan> =
  mongoose.models.SubscriptionPlan ??
  mongoose.model<ISubscriptionPlan>(
    "SubscriptionPlan",
    SubscriptionPlanSchema
  );

export interface ISubscription {
  _id: string;
  organizationId: string;
  planId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  trialEndsAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date | null;
  canceledAt: Date | null;
  externalProvider: string | null;
  externalSubscriptionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const SubscriptionSchema = new Schema<ISubscription>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, unique: true },
    planId: { type: String, required: true, index: true },
    status: {
      type: String,
      enum: Object.values(SubscriptionStatus),
      default: SubscriptionStatus.ACTIVE,
      index: true,
    },
    billingCycle: {
      type: String,
      enum: Object.values(BillingCycle),
      default: BillingCycle.MONTHLY,
    },
    trialEndsAt: { type: Date, default: null },
    currentPeriodStart: { type: Date, default: () => new Date() },
    currentPeriodEnd: { type: Date, default: null },
    canceledAt: { type: Date, default: null },
    externalProvider: { type: String, default: null },
    externalSubscriptionId: { type: String, default: null },
  },
  {
    collection: "subscriptions",
    timestamps: true,
  }
);

SubscriptionSchema.index({ externalProvider: 1, externalSubscriptionId: 1 });

export const SubscriptionModel: Model<ISubscription> =
  mongoose.models.Subscription ??
  mongoose.model<ISubscription>("Subscription", SubscriptionSchema);

export interface IFeatureLimit {
  _id: string;
  planId: string;
  featureKey: string;
  limitValue: number | null;
  isEnabled: boolean;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const FeatureLimitSchema = new Schema<IFeatureLimit>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    planId: { type: String, required: true, index: true },
    featureKey: { type: String, required: true },
    limitValue: { type: Number, default: null },
    isEnabled: { type: Boolean, default: true },
    description: { type: String, default: null },
  },
  {
    collection: "feature_limits",
    timestamps: true,
  }
);

FeatureLimitSchema.index({ planId: 1, featureKey: 1 }, { unique: true });

export const FeatureLimitModel: Model<IFeatureLimit> =
  mongoose.models.FeatureLimit ??
  mongoose.model<IFeatureLimit>("FeatureLimit", FeatureLimitSchema);
