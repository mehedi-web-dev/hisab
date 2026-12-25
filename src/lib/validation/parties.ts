import { z } from "zod";

const nonNegativeDecimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,4})?$/, "Invalid monetary amount format");

const partyBaseFields = {
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().email().toLowerCase().nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  alternatePhone: z.string().trim().max(40).nullable().optional(),
  companyName: z.string().trim().max(150).nullable().optional(),
  billingAddress: z.string().trim().max(500).nullable().optional(),
  shippingAddress: z.string().trim().max(500).nullable().optional(),
  taxId: z.string().trim().max(80).nullable().optional(),
  contactPerson: z.string().trim().max(120).nullable().optional(),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  creditLimit: nonNegativeDecimalSchema.optional().default("0.00"),
  paymentTerms: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
};

export const createCustomerSchema = z.object({
  customerCode: z.string().trim().min(2).max(30).toUpperCase(),
  ...partyBaseFields,
  openingBalance: nonNegativeDecimalSchema.optional().default("0.00"),
  openingBalanceDate: z.coerce.date().optional(),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

export const updateCustomerSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  email: z.string().trim().email().toLowerCase().nullable().optional(),
  phone: z.string().trim().max(40).nullable().optional(),
  alternatePhone: z.string().trim().max(40).nullable().optional(),
  companyName: z.string().trim().max(150).nullable().optional(),
  billingAddress: z.string().trim().max(500).nullable().optional(),
  shippingAddress: z.string().trim().max(500).nullable().optional(),
  taxId: z.string().trim().max(80).nullable().optional(),
  contactPerson: z.string().trim().max(120).nullable().optional(),
  creditLimit: nonNegativeDecimalSchema.optional(),
  paymentTerms: z.string().trim().max(120).nullable().optional(),
  notes: z.string().trim().max(1000).nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createVendorSchema = z.object({
  vendorCode: z.string().trim().min(2).max(30).toUpperCase(),
  ...partyBaseFields,
  openingBalance: nonNegativeDecimalSchema.optional().default("0.00"),
  openingBalanceDate: z.coerce.date().optional(),
  idempotencyKey: z.string().trim().min(4).max(128).optional(),
});

export const updateVendorSchema = updateCustomerSchema;

export const listPartiesQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const partyStatementQuerySchema = z.object({
  fromDate: z.coerce.date().optional(),
  toDate: z.coerce.date().optional(),
});
