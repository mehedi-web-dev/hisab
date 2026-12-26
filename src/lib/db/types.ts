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

export const JournalEntryType = {
  STANDARD: "STANDARD",
  OPENING_BALANCE: "OPENING_BALANCE",
  REVERSAL: "REVERSAL",
} as const;
export type JournalEntryType =
  (typeof JournalEntryType)[keyof typeof JournalEntryType];

export const FiscalPeriodStatus = {
  OPEN: "OPEN",
  CLOSED: "CLOSED",
  LOCKED: "LOCKED",
} as const;
export type FiscalPeriodStatus =
  (typeof FiscalPeriodStatus)[keyof typeof FiscalPeriodStatus];

export const CashFlowCategory = {
  OPERATING: "OPERATING",
  INVESTING: "INVESTING",
  FINANCING: "FINANCING",
  CASH_EQUIVALENT: "CASH_EQUIVALENT",
  NON_CASH: "NON_CASH",
} as const;
export type CashFlowCategory =
  (typeof CashFlowCategory)[keyof typeof CashFlowCategory];

export const ProductType = {
  PRODUCT: "PRODUCT",
  SERVICE: "SERVICE",
} as const;
export type ProductType = (typeof ProductType)[keyof typeof ProductType];

export const StockMovementType = {
  OPENING_STOCK: "OPENING_STOCK",
  PURCHASE_RECEIPT: "PURCHASE_RECEIPT",
  SALES_ISSUE: "SALES_ISSUE",
  ADJUSTMENT: "ADJUSTMENT",
  TRANSFER: "TRANSFER",
} as const;
export type StockMovementType =
  (typeof StockMovementType)[keyof typeof StockMovementType];

export const InventoryValuationMethod = {
  FIFO: "FIFO",
  WEIGHTED_AVERAGE: "WEIGHTED_AVERAGE",
} as const;
export type InventoryValuationMethod =
  (typeof InventoryValuationMethod)[keyof typeof InventoryValuationMethod];

const DEFAULT_SCALE = 4;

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
 * Parses a decimal string or Decimal128 into integer minor units (10^scale)
 * without using JavaScript floating-point arithmetic.
 */
export function parseDecimalToMinorUnits(
  value: string | mongoose.Types.Decimal128,
  scale = DEFAULT_SCALE
): bigint {
  const raw = value.toString().trim();
  if (!raw) return BigInt(0);
  const negative = raw.startsWith("-");
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart = "0", fracPart = ""] = unsigned.split(".");
  const cleanWhole = wholePart.replace(/[^0-9]/g, "") || "0";
  const cleanFrac = fracPart.replace(/[^0-9]/g, "");
  const paddedFrac = cleanFrac.padEnd(scale, "0").slice(0, scale);
  const factor = BigInt(10) ** BigInt(scale);
  const combined = BigInt(cleanWhole) * factor + BigInt(paddedFrac || "0");
  return negative ? -combined : combined;
}

/**
 * Converts integer minor units (scale 4) to a fixed decimal string (default 2 decimals)
 * without floating-point arithmetic.
 */
export function minorUnitsToFixed(
  units: bigint,
  decimals = 2,
  scale = DEFAULT_SCALE
): string {
  const negative = units < BigInt(0);
  const abs = negative ? -units : units;
  const factor = BigInt(10) ** BigInt(scale);
  const whole = abs / factor;
  const frac = (abs % factor).toString().padStart(scale, "0");

  if (decimals <= 0) {
    return `${negative ? "-" : ""}${whole.toString()}`;
  }

  const displayFrac =
    decimals <= scale
      ? frac.slice(0, decimals)
      : frac.padEnd(decimals, "0");

  return `${negative ? "-" : ""}${whole.toString()}.${displayFrac}`;
}

/**
 * Converts integer minor units (scale 4) into a MongoDB Decimal128.
 */
export function minorUnitsToDecimal128(
  units: bigint,
  scale = DEFAULT_SCALE
): mongoose.Types.Decimal128 {
  return mongoose.Types.Decimal128.fromString(
    minorUnitsToFixed(units, scale, scale)
  );
}

/**
 * Formats a MongoDB Decimal128 (or string/number) into a fixed-decimal string
 * using exact BigInt minor-unit math.
 */
export function decimal128ToFixed(
  value: mongoose.Types.Decimal128 | string | number | null | undefined,
  decimals = 2
): string {
  if (value === null || value === undefined) {
    return minorUnitsToFixed(BigInt(0), decimals);
  }
  const units = parseDecimalToMinorUnits(String(value));
  return minorUnitsToFixed(units, decimals);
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
