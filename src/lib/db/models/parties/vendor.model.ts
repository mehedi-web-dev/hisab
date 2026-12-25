import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IVendor {
  _id: string;
  organizationId: string;
  vendorCode: string;
  name: string;
  email: string | null;
  phone: string | null;
  alternatePhone: string | null;
  companyName: string | null;
  billingAddress: string | null;
  shippingAddress: string | null;
  taxId: string | null;
  contactPerson: string | null;
  openingBalance: mongoose.Types.Decimal128;
  openingBalancePosted: boolean;
  openingBalanceEntryId: string | null;
  currency: string;
  creditLimit: mongoose.Types.Decimal128;
  paymentTerms: string | null;
  notes: string | null;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VendorSchema = new Schema<IVendor>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    vendorCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    email: { type: String, default: null, lowercase: true, trim: true },
    phone: { type: String, default: null, trim: true },
    alternatePhone: { type: String, default: null, trim: true },
    companyName: { type: String, default: null, trim: true },
    billingAddress: { type: String, default: null, trim: true },
    shippingAddress: { type: String, default: null, trim: true },
    taxId: { type: String, default: null, trim: true },
    contactPerson: { type: String, default: null, trim: true },
    openingBalance: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    openingBalancePosted: { type: Boolean, default: false },
    openingBalanceEntryId: { type: String, default: null },
    currency: { type: String, required: true, uppercase: true, default: "BDT" },
    creditLimit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    paymentTerms: { type: String, default: null, trim: true },
    notes: { type: String, default: null, trim: true },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "vendors",
    timestamps: true,
  }
);

VendorSchema.index({ organizationId: 1, vendorCode: 1 }, { unique: true });
VendorSchema.index({ organizationId: 1, isActive: 1, name: 1 });
VendorSchema.index({ organizationId: 1, email: 1 });
VendorSchema.index({ organizationId: 1, phone: 1 });

export const VendorModel: Model<IVendor> =
  mongoose.models.Vendor ??
  mongoose.model<IVendor>("Vendor", VendorSchema);
