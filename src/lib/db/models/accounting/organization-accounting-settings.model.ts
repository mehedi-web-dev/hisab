import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IOrganizationAccountingSettings {
  _id: string;
  organizationId: string;
  baseCurrency: string;
  fiscalYearStartMonth: number;
  retainedEarningsAccountId: string | null;
  defaultCashAccountId: string | null;
  requireApprovalForPosting: boolean;
  entryNumberPrefix: string;
  nextEntryNumber: number;
  createdAt: Date;
  updatedAt: Date;
}

const OrganizationAccountingSettingsSchema =
  new Schema<IOrganizationAccountingSettings>(
    {
      _id: { type: String, default: () => crypto.randomUUID() },
      organizationId: { type: String, required: true, unique: true },
      baseCurrency: { type: String, default: "BDT", uppercase: true },
      fiscalYearStartMonth: { type: Number, default: 7, min: 1, max: 12 },
      retainedEarningsAccountId: { type: String, default: null },
      defaultCashAccountId: { type: String, default: null },
      requireApprovalForPosting: { type: Boolean, default: false },
      entryNumberPrefix: { type: String, default: "JE-" },
      nextEntryNumber: { type: Number, default: 1, min: 1 },
    },
    {
      collection: "organization_accounting_settings",
      timestamps: true,
    }
  );

export const OrganizationAccountingSettingsModel: Model<IOrganizationAccountingSettings> =
  mongoose.models.OrganizationAccountingSettings ??
  mongoose.model<IOrganizationAccountingSettings>(
    "OrganizationAccountingSettings",
    OrganizationAccountingSettingsSchema
  );
