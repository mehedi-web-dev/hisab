import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { JournalEntryStatus } from "@/lib/db/types";

export interface IJournalEntry {
  _id: string;
  organizationId: string;
  entryNumber: string;
  entryDate: Date;
  fiscalPeriodId: string;
  description: string;
  reference: string | null;
  status: JournalEntryStatus;
  totalDebit: mongoose.Types.Decimal128;
  totalCredit: mongoose.Types.Decimal128;
  postedAt: Date | null;
  postedByUserId: string | null;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

const JournalEntrySchema = new Schema<IJournalEntry>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    entryNumber: { type: String, required: true, trim: true },
    entryDate: { type: Date, required: true },
    fiscalPeriodId: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    reference: { type: String, default: null },
    status: {
      type: String,
      enum: Object.values(JournalEntryStatus),
      default: JournalEntryStatus.DRAFT,
    },
    totalDebit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.00"),
    },
    totalCredit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.00"),
    },
    postedAt: { type: Date, default: null },
    postedByUserId: { type: String, default: null },
    reversesEntryId: { type: String, default: null },
    reversedByEntryId: { type: String, default: null },
    createdByUserId: { type: String, required: true },
  },
  {
    collection: "journal_entries",
    timestamps: true,
  }
);

JournalEntrySchema.index({ organizationId: 1, entryNumber: 1 }, { unique: true });
JournalEntrySchema.index({ organizationId: 1, status: 1, entryDate: -1 });
JournalEntrySchema.index({ organizationId: 1, fiscalPeriodId: 1 });

/**
 * Immutability guard: once a journal entry is POSTED or REVERSED, financial fields
 * cannot be edited; only marking a POSTED entry as REVERSED via a reversal entry is allowed.
 */
JournalEntrySchema.pre("save", function () {
  if (!this.isNew && this.isModified()) {
    const previousStatus = this.get("status");
    const modifiedPaths = this.modifiedPaths();
    const onlyReversalTransition =
      previousStatus === JournalEntryStatus.REVERSED &&
      modifiedPaths.every(
        (p) => p === "status" || p === "reversedByEntryId" || p === "updatedAt"
      );

    if (
      (previousStatus === JournalEntryStatus.POSTED ||
        previousStatus === JournalEntryStatus.REVERSED) &&
      !onlyReversalTransition
    ) {
      throw new Error(
        "Posted journal entries are immutable. Create a reversal entry instead."
      );
    }
  }
});

export const JournalEntryModel: Model<IJournalEntry> =
  mongoose.models.JournalEntry ??
  mongoose.model<IJournalEntry>("JournalEntry", JournalEntrySchema);
