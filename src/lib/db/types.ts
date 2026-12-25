import mongoose from "mongoose";

export const OrganizationRole = {
  OWNER: "OWNER",
  ADMIN: "ADMIN",
  ACCOUNTANT: "ACCOUNTANT",
  STAFF: "STAFF",
  VIEWER: "VIEWER",
} as const;
export type OrganizationRole =
  (typeof OrganizationRole)[keyof typeof OrganizationRole];

export const InvitationStatus = {
  PENDING: "PENDING",
  ACCEPTED: "ACCEPTED",
  REVOKED: "REVOKED",
  EXPIRED: "EXPIRED",
} as const;
export type InvitationStatus =
  (typeof InvitationStatus)[keyof typeof InvitationStatus];

export const PlanCode = {
  FREE: "FREE",
  STARTER: "STARTER",
  BUSINESS: "BUSINESS",
  ENTERPRISE: "ENTERPRISE",
} as const;
export type PlanCode = (typeof PlanCode)[keyof typeof PlanCode];

export const SubscriptionStatus = {
  TRIALING: "TRIALING",
  ACTIVE: "ACTIVE",
  PAST_DUE: "PAST_DUE",
  CANCELED: "CANCELED",
  EXPIRED: "EXPIRED",
} as const;
export type SubscriptionStatus =
  (typeof SubscriptionStatus)[keyof typeof SubscriptionStatus];

export const BillingCycle = {
  MONTHLY: "MONTHLY",
  ANNUAL: "ANNUAL",
} as const;
export type BillingCycle = (typeof BillingCycle)[keyof typeof BillingCycle];

export const AccountType = {
  ASSET: "ASSET",
  LIABILITY: "LIABILITY",
  EQUITY: "EQUITY",
  REVENUE: "REVENUE",
  EXPENSE: "EXPENSE",
} as const;
export type AccountType = (typeof AccountType)[keyof typeof AccountType];

export const JournalEntryStatus = {
  DRAFT: "DRAFT",
  POSTED: "POSTED",
  REVERSED: "REVERSED",
} as const;
export type JournalEntryStatus =
  (typeof JournalEntryStatus)[keyof typeof JournalEntryStatus];

export const FiscalPeriodStatus = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  LOCKED: "LOCKED",
} as const;
export type FiscalPeriodStatus =
  (typeof FiscalPeriodStatus)[keyof typeof FiscalPeriodStatus];

/**
 * Converts a numeric string or number to MongoDB Decimal128.
 */
export function toDecimal128(
  value: string | number | mongoose.Types.Decimal128
): mongoose.Types.Decimal128 {
  if (value instanceof mongoose.Types.Decimal128) {
    return value;
  }
  return mongoose.Types.Decimal128.fromString(String(value));
}

/**
 * Formats a MongoDB Decimal128 (or string/number) into a fixed-2-decimal string.
 */
export function decimal128ToFixed(
  value: mongoose.Types.Decimal128 | string | number | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined) {
    return (0).toFixed(decimals);
  }
  const str = value.toString();
  const num = Number.parseFloat(str);
  if (Number.isNaN(num)) {
    return (0).toFixed(decimals);
  }
  return num.toFixed(decimals);
}

/**
 * Parses a decimal string into integer minor units (4 decimal places) to avoid floating-point drift.
 */
export function parseDecimalToMinorUnits(
  value: string | mongoose.Types.Decimal128,
  scale = 4
): bigint {
  const raw = value.toString().trim();
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");
  const paddedFrac = fracPart.padEnd(scale, "0").slice(0, scale);
  const combined = BigInt(wholePart || "0") * BigInt(10 ** scale) + BigInt(paddedFrac || "0");
  return negative ? -combined : combined;
}

/**
 * Validates that total debit equals total credit across journal lines using exact integer minor units.
 */
export function isBalancedJournalLines(
  lines: Array<{
    debit: string | mongoose.Types.Decimal128;
    credit: string | mongoose.Types.Decimal128;
  }>
): boolean {
  if (lines.length === 0) return false;

  let totalDebit = BigInt(0);
  let totalCredit = BigInt(0);

  for (const line of lines) {
    const d = parseDecimalToMinorUnits(line.debit);
    const c = parseDecimalToMinorUnits(line.credit);
    if (d < BigInt(0) || c < BigInt(0)) return false;
    totalDebit += d;
    totalCredit += c;
  }

  return totalDebit > BigInt(0) && totalDebit === totalCredit;
}
