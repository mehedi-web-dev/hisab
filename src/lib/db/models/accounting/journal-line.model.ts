import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IJournalLine {
  _id: string;
  organizationId: string;
  journalEntryId: string;
  accountId: string;
  customerId: string | null;
  vendorId: string | null;
  lineNumber: number;
  description: string | null;
  debit: mongoose.Types.Decimal128;
  credit: mongoose.Types.Decimal128;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

const JournalLineSchema = new Schema<IJournalLine>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    journalEntryId: { type: String, required: true },
    accountId: { type: String, required: true },
    customerId: { type: String, default: null },
    vendorId: { type: String, default: null },
    lineNumber: { type: Number, required: true, min: 1 },
    description: { type: String, default: null },
    debit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.00"),
    },
    credit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.00"),
    },
    currency: { type: String, required: true, uppercase: true },
  },
  {
    collection: "journal_lines",
    timestamps: true,
  }
);

JournalLineSchema.index(
  { organizationId: 1, journalEntryId: 1, lineNumber: 1 },
  { unique: true }
);
JournalLineSchema.index({ organizationId: 1, accountId: 1 });
JournalLineSchema.index({ organizationId: 1, customerId: 1 });
JournalLineSchema.index({ organizationId: 1, vendorId: 1 });

export const JournalLineModel: Model<IJournalLine> =
  mongoose.models.JournalLine ??
  mongoose.model<IJournalLine>("JournalLine", JournalLineSchema);
