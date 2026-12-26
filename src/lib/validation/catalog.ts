import { z } from "zod";
import { ProductType } from "@/lib/db/types";

const nonNegativeDecimalSchema = z
  .string()
  .trim()
  .regex(/^\d+(?:\.\d{1,4})?$/, "Invalid decimal amount format");

export const createUnitSchema = z.object({
  unitCode: z.string().trim().min(1).max(20).toUpperCase(),
  name: z.string().trim().min(1).max(80),
  symbol: z.string().trim().min(1).max(16),
  decimalPrecision: z.number().int().min(0).max(4).default(2),
});

export const updateUnitSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  symbol: z.string().trim().min(1).max(16).optional(),
  decimalPrecision: z.number().int().min(0).max(4).optional(),
  isActive: z.boolean().optional(),
});

export const createCategorySchema = z.object({
  categoryCode: z.string().trim().min(2).max(30).toUpperCase(),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).nullable().optional(),
  parentCategoryId: z.string().uuid().nullable().optional(),
});

export const updateCategorySchema = z.object({
  name: z.string().trim().min(2).max(120).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  parentCategoryId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const createProductSchema = z.object({
  sku: z.string().trim().min(2).max(40).toUpperCase(),
  name: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  productType: z
    .enum([ProductType.PRODUCT, ProductType.SERVICE])
    .default(ProductType.PRODUCT),
  unitId: z.string().uuid().nullable().optional(),
  unitOfMeasurement: z.string().trim().min(1).max(30).optional(),
  purchasePrice: nonNegativeDecimalSchema.optional().default("0.00"),
  sellingPrice: nonNegativeDecimalSchema.optional().default("0.00"),
  currency: z.string().trim().toUpperCase().length(3).optional(),
  taxRate: nonNegativeDecimalSchema.optional().default("0.00"),
  isInventoryTracked: z.boolean().optional(),
  minimumStockLevel: nonNegativeDecimalSchema.optional().default("0.00"),
  preferredVendorId: z.string().uuid().nullable().optional(),
  inventoryAssetAccountId: z.string().uuid().nullable().optional(),
  salesRevenueAccountId: z.string().uuid().nullable().optional(),
  cogsAccountId: z.string().uuid().nullable().optional(),
  purchaseExpenseAccountId: z.string().uuid().nullable().optional(),
  salesTaxPayableAccountId: z.string().uuid().nullable().optional(),
});

export const updateProductSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  description: z.string().trim().max(1000).nullable().optional(),
  categoryId: z.string().uuid().nullable().optional(),
  unitId: z.string().uuid().nullable().optional(),
  unitOfMeasurement: z.string().trim().min(1).max(30).optional(),
  purchasePrice: nonNegativeDecimalSchema.optional(),
  sellingPrice: nonNegativeDecimalSchema.optional(),
  taxRate: nonNegativeDecimalSchema.optional(),
  isInventoryTracked: z.boolean().optional(),
  minimumStockLevel: nonNegativeDecimalSchema.optional(),
  preferredVendorId: z.string().uuid().nullable().optional(),
  inventoryAssetAccountId: z.string().uuid().nullable().optional(),
  salesRevenueAccountId: z.string().uuid().nullable().optional(),
  cogsAccountId: z.string().uuid().nullable().optional(),
  purchaseExpenseAccountId: z.string().uuid().nullable().optional(),
  salesTaxPayableAccountId: z.string().uuid().nullable().optional(),
  isActive: z.boolean().optional(),
});

export const updateProductAccountMappingsSchema = z.object({
  inventoryAssetAccountId: z.string().uuid().nullable().optional(),
  salesRevenueAccountId: z.string().uuid().nullable().optional(),
  cogsAccountId: z.string().uuid().nullable().optional(),
  purchaseExpenseAccountId: z.string().uuid().nullable().optional(),
  salesTaxPayableAccountId: z.string().uuid().nullable().optional(),
});

export const listProductsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  categoryId: z.string().uuid().optional(),
  productType: z.enum([ProductType.PRODUCT, ProductType.SERVICE]).optional(),
  isActive: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? undefined : v === "true")),
  sortBy: z
    .enum(["createdAt", "name", "sku", "sellingPrice", "purchasePrice"])
    .default("createdAt"),
  sortOrder: z.enum(["asc", "desc"]).default("desc"),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});
