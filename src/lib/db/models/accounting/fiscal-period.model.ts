import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { FiscalPeriodStatus } from "@/lib/db/types";

export interface IFiscalPeriod {
  _id: string;
  organizationId: string;
  fiscalYear: number;
  periodNumber: number;
  name: string;
  startDate: Date;
  endDate: Date;
  status: FiscalPeriodStatus;
  closedAt: Date | null;
  closedByUserId: string | null;
  reopenedAt: Date | null;
  reopenedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const FiscalPeriodSchema = new Schema<IFiscalPeriod>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    fiscalYear: { type: Number, required: true },
    periodNumber: { type: Number, required: true, min: 0, max: 12 },
    name: { type: String, required: true, trim: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: Object.values(FiscalPeriodStatus),
      default: FiscalPeriodStatus.OPEN,
    },
    closedAt: { type: Date, default: null },
    closedByUserId: { type: String, default: null },
    reopenedAt: { type: Date, default: null },
    reopenedByUserId: { type: String, default: null },
  },
  {
    collection: "fiscal_periods",
    timestamps: true,
  }
);

FiscalPeriodSchema.index(
  { organizationId: 1, fiscalYear: 1, periodNumber: 1 },
  { unique: true }
);
FiscalPeriodSchema.index({ organizationId: 1, startDate: 1, endDate: 1 });
FiscalPeriodSchema.index({ organizationId: 1, status: 1 });

export const FiscalPeriodModel: Model<IFiscalPeriod> =
  mongoose.models.FiscalPeriod ??
  mongoose.model<IFiscalPeriod>("FiscalPeriod", FiscalPeriodSchema);
