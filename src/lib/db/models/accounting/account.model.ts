import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { AccountType, CashFlowCategory } from "@/lib/db/types";

export interface IAccount {
  _id: string;
  organizationId: string;
  code: string;
  name: string;
  type: AccountType;
  category: string;
  subcategory: string | null;
  cashFlowCategory: CashFlowCategory | null;
  parentAccountId: string | null;
  currency: string;
  isSystem: boolean;
  isActive: boolean;
  description: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AccountSchema = new Schema<IAccount>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    code: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: Object.values(AccountType),
      required: true,
    },
    category: { type: String, required: true, trim: true, default: "GENERAL" },
    subcategory: { type: String, default: null, trim: true },
    cashFlowCategory: {
      type: String,
      enum: [...Object.values(CashFlowCategory), null],
      default: null,
    },
    parentAccountId: { type: String, default: null },
    currency: { type: String, required: true, uppercase: true },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
    description: { type: String, default: null },
  },
  {
    collection: "accounts",
    timestamps: true,
  }
);

AccountSchema.index({ organizationId: 1, code: 1 }, { unique: true });
AccountSchema.index({ organizationId: 1, type: 1, isActive: 1 });
AccountSchema.index({ organizationId: 1, parentAccountId: 1 });

export const AccountModel: Model<IAccount> =
  mongoose.models.Account ??
  mongoose.model<IAccount>("Account", AccountSchema);
