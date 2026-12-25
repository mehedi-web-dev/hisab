import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IOrganization {
  _id: string;
  name: string;
  slug: string;
  currency: string;
  fiscalYearStartMonth: number;
  timezone: string;
  locale: string;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationSchema = new Schema<IOrganization>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    currency: { type: String, default: "BDT", uppercase: true },
    fiscalYearStartMonth: { type: Number, default: 7, min: 1, max: 12 },
    timezone: { type: String, default: "Asia/Dhaka" },
    locale: { type: String, default: "en" },
  },
  {
    collection: "organizations",
    timestamps: true,
  }
);

export const OrganizationModel: Model<IOrganization> =
  mongoose.models.Organization ??
  mongoose.model<IOrganization>("Organization", OrganizationSchema);
