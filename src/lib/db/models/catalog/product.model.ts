import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { ProductType } from "@/lib/db/types";

export interface IProduct {
  _id: string;
  organizationId: string;
  sku: string;
  name: string;
  description: string | null;
  categoryId: string | null;
  productType: ProductType;
  unitId: string | null;
  unitOfMeasurement: string;
  purchasePrice: mongoose.Types.Decimal128;
  sellingPrice: mongoose.Types.Decimal128;
  currency: string;
  taxRate: mongoose.Types.Decimal128;
  isInventoryTracked: boolean;
  minimumStockLevel: mongoose.Types.Decimal128;
  preferredVendorId: string | null;
  inventoryAssetAccountId: string | null;
  salesRevenueAccountId: string | null;
  cogsAccountId: string | null;
  purchaseExpenseAccountId: string | null;
  salesTaxPayableAccountId: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductSchema = new Schema<IProduct>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    sku: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null, trim: true },
    categoryId: { type: String, default: null },
    productType: {
      type: String,
      enum: Object.values(ProductType),
      required: true,
      default: ProductType.PRODUCT,
    },
    unitId: { type: String, default: null },
    unitOfMeasurement: { type: String, required: true, trim: true, default: "PCS" },
    purchasePrice: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    sellingPrice: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    currency: { type: String, required: true, uppercase: true, default: "BDT" },
    taxRate: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    isInventoryTracked: { type: Boolean, default: true },
    minimumStockLevel: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    preferredVendorId: { type: String, default: null },
    inventoryAssetAccountId: { type: String, default: null },
    salesRevenueAccountId: { type: String, default: null },
    cogsAccountId: { type: String, default: null },
    purchaseExpenseAccountId: { type: String, default: null },
    salesTaxPayableAccountId: { type: String, default: null },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "catalog_products",
    timestamps: true,
  }
);

ProductSchema.index({ organizationId: 1, sku: 1 }, { unique: true });
ProductSchema.index({ organizationId: 1, productType: 1, isActive: 1 });
ProductSchema.index({ organizationId: 1, categoryId: 1 });
ProductSchema.index({ organizationId: 1, preferredVendorId: 1 });

export const ProductModel: Model<IProduct> =
  mongoose.models.Product ??
  mongoose.model<IProduct>("Product", ProductSchema);
