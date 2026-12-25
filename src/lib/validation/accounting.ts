import { z } from "zod";
import { AccountType, CashFlowCategory } from "@/lib/db/types";

const decimalStringSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,4})?$/, "Invalid monetary amount format");

export const createAccountSchema = z.object({
  code: z.string().trim().min(1).max(20),
  name: z.string().trim().min(2).max(120),
  type: z.enum([
    AccountType.ASSET,
    AccountType.LIABILITY,
    AccountType.EQUITY,
    AccountType.REVENUE,
    AccountType.EXPENSE,
  ]),
  category: z.string().trim().min(2).max(60).default("GENERAL"),
  subcategory: z.string().trim().max(60).nullable().optional(),
  cashFlowCategory: z
    .enum([
      CashFlowCategory.OPERATING,
      CashFlowCategory.INVESTING,
      CashFlowCategory.FINANCING,
      CashFlowCategory.CASH_EQUIVALENT,
      CashFlowCategory.NON_CASH,
    ])
    .nullable()
    .optional(),
  parentAccountId: z.string().uuid().nullable().optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const updateAccountSchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  subcategory: z.string().trim().max(60).nullable().optional(),
  cashFlowCategory: z
    .enum([
      CashFlowCategory.OPERATING,
      CashFlowCategory.INVESTING,
      CashFlowCategory.FINANCING,
      CashFlowCategory.CASH_EQUIVALENT,
      CashFlowCategory.NON_CASH,
    ])
    .nullable()
    .optional(),
  parentAccountId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
  description: z.string().trim().max(500).nullable().optional(),
});

export const createFiscalPeriodSchema = z.object({
  fiscalYear: z.number().int().min(2000).max(2100),
  periodNumber: z.number().int().min(0).max(12),
  name: z.string().trim().min(2).max(80),
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

export const journalLineInputSchema = z
  .object({
    accountId: z.string().uuid(),
    description: z.string().trim().max(300).nullable().optional(),
    debit: decimalStringSchema.default("0.00"),
    credit: decimalStringSchema.default("0.00"),
  })
  .refine(
    (line) => {
      const hasDebit = Number(line.debit) > 0;
      const hasCredit = Number(line.credit) > 0;
      return (hasDebit && !hasCredit) || (!hasDebit && hasCredit);
    },
    { message: "Each journal line must have either a positive debit or credit, not both." }
  );

export const journalAttachmentSchema = z.object({
  fileName: z.string().trim().min(1).max(255),
  url: z.string().trim().url().max(1000),
  mimeType: z.string().trim().min(1).max(120),
  sizeBytes: z.number().int().nonnegative().optional(),
});

export const createJournalEntrySchema = z.object({
  entryDate: z.coerce.date(),
  description: z.string().trim().min(2).max(500),
  reference: z.string().trim().max(120).nullable().optional(),
  attachments: z.array(journalAttachmentSchema).max(10).optional().default([]),
  idempotencyKey: z.string().trim().min(4).max(128).nullable().optional(),
  lines: z.array(journalLineInputSchema).min(2),
});

export const updateDraftJournalEntrySchema = z.object({
  entryDate: z.coerce.date().optional(),
  description: z.string().trim().min(2).max(500).optional(),
  reference: z.string().trim().max(120).nullable().optional(),
  attachments: z.array(journalAttachmentSchema).max(10).optional(),
  lines: z.array(journalLineInputSchema).min(2).optional(),
});

export const reverseJournalEntrySchema = z.object({
  reversalDate: z.coerce.date().optional(),
  reason: z.string().trim().min(2).max(300),
});

export const openingBalanceLineSchema = z.object({
  accountId: z.string().uuid(),
  debit: decimalStringSchema.default("0.00"),
  credit: decimalStringSchema.default("0.00"),
  description: z.string().trim().max(300).nullable().optional(),
});

export const createOpeningBalancesSchema = z.object({
  fiscalYear: z.number().int().min(2000).max(2100),
  entryDate: z.coerce.date(),
  description: z.string().trim().min(2).max(300).default("Opening Balances"),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
  lines: z.array(openingBalanceLineSchema).min(2),
});

export const balanceSheetQuerySchema = z.object({
  asOfDate: z.coerce.date().optional(),
});

export const incomeStatementQuerySchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  comparePrevious: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => v === "true"),
});

export const cashFlowQuerySchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
});

export const financialComparisonQuerySchema = z.object({
  startDate: z.coerce.date(),
  endDate: z.coerce.date(),
  compareStartDate: z.coerce.date().optional(),
  compareEndDate: z.coerce.date().optional(),
});
