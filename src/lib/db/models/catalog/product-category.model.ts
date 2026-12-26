import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IProductCategory {
  _id: string;
  organizationId: string;
  categoryCode: string;
  name: string;
  description: string | null;
  parentCategoryId: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ProductCategorySchema = new Schema<IProductCategory>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    categoryCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: null, trim: true },
    parentCategoryId: { type: String, default: null },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "product_categories",
    timestamps: true,
  }
);

ProductCategorySchema.index(
  { organizationId: 1, categoryCode: 1 },
  { unique: true }
);
ProductCategorySchema.index({ organizationId: 1, parentCategoryId: 1 });
ProductCategorySchema.index({ organizationId: 1, isActive: 1, name: 1 });

export const ProductCategoryModel: Model<IProductCategory> =
  mongoose.models.ProductCategory ??
  mongoose.model<IProductCategory>(
    "ProductCategory",
    ProductCategorySchema
  );
