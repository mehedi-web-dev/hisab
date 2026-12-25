import {
  BillingCycle,
  PlanCode,
  SubscriptionStatus,
} from "@/lib/db/types";

export interface CheckoutSessionParams {
  organizationId: string;
  planCode: PlanCode;
  billingCycle: BillingCycle;
  successUrl: string;
  cancelUrl: string;
}

export interface CheckoutSessionResult {
  provider: string;
  sessionId: string;
  redirectUrl: string;
}

export interface PortalSessionParams {
  organizationId: string;
  externalSubscriptionId: string;
  returnUrl: string;
}

/**
 * Clean abstraction for future payment gateway integrations (Stripe, SSLCommerz, Paddle, etc.).
 * Payment provider logic must stay behind this interface and never be hardcoded in core modules.
 */
export interface BillingProviderAdapter {
  readonly providerName: string;
  createCheckoutSession(
    params: CheckoutSessionParams
  ): Promise<CheckoutSessionResult>;
  createCustomerPortalSession(
    params: PortalSessionParams
  ): Promise<{ redirectUrl: string }>;
  cancelSubscription(externalSubscriptionId: string): Promise<void>;
}

export interface FeatureAccessResult {
  featureKey: string;
  allowed: boolean;
  isEnabled: boolean;
  limitValue: number | null;
  currentUsage?: number;
}

export interface SubscriptionSummary {
  id: string;
  organizationId: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  trialEndsAt: Date | null;
  currentPeriodStart: Date;
  currentPeriodEnd: Date | null;
  plan: {
    id: string;
    code: PlanCode;
    name: string;
    description: string | null;
    monthlyPrice: string;
    annualPrice: string;
    currency: string;
    featureLimits: Array<{
      featureKey: string;
      limitValue: number | null;
      isEnabled: boolean;
      description: string | null;
    }>;
  };
}
