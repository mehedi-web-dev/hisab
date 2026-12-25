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

const DEFAULT_SCALE = 4;

/**
 * Parses a decimal string into integer minor units (10^scale)
 * without using JavaScript floating-point arithmetic.
 */
export function parseDecimalToMinorUnits(
  value: string | { toString(): string },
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
