import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { JournalEntryStatus, JournalEntryType } from "@/lib/db/types";

export interface IJournalAttachment {
  fileName: string;
  url: string;
  mimeType: string;
  sizeBytes?: number;
}

export interface IJournalEntry {
  _id: string;
  organizationId: string;
  entryNumber: string;
  entryType: JournalEntryType;
  entryDate: Date;
  fiscalPeriodId: string;
  description: string;
  reference: string | null;
  attachments: IJournalAttachment[];
  status: JournalEntryStatus;
  totalDebit: mongoose.Types.Decimal128;
  totalCredit: mongoose.Types.Decimal128;
  idempotencyKey: string | null;
  postedAt: Date | null;
  postedByUserId: string | null;
  reversesEntryId: string | null;
  reversedByEntryId: string | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

const AttachmentSchema = new Schema<IJournalAttachment>(
  {
    fileName: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, default: 0 },
  },
  { _id: false }
);

const JournalEntrySchema = new Schema<IJournalEntry>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    entryNumber: { type: String, required: true, trim: true },
    entryType: {
      type: String,
      enum: Object.values(JournalEntryType),
      default: JournalEntryType.STANDARD,
    },
    entryDate: { type: Date, required: true },
    fiscalPeriodId: { type: String, required: true },
    description: { type: String, required: true, trim: true },
    reference: { type: String, default: null },
    attachments: { type: [AttachmentSchema], default: [] },
    status: {
      type: String,
      enum: Object.values(JournalEntryStatus),
      default: JournalEntryStatus.DRAFT,
    },
    totalDebit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    totalCredit: {
      type: Schema.Types.Decimal128,
      required: true,
      default: () => mongoose.Types.Decimal128.fromString("0.0000"),
    },
    idempotencyKey: { type: String, default: null },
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
JournalEntrySchema.index(
  { organizationId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: "string" } },
  }
);

JournalEntrySchema.post("init", function (doc) {
  doc.$locals.originalStatus = doc.status;
});

/**
 * Immutability guard:
 * - Allows DRAFT -> DRAFT edits and DRAFT -> POSTED transition.
 * - Allows POSTED -> REVERSED transition ONLY when updating `status` and `reversedByEntryId`.
 * - Rejects any other modification to POSTED or REVERSED journal entries.
 */
JournalEntrySchema.pre("save", function () {
  if (this.isNew || !this.isModified()) {
    return;
  }

  const originalStatus =
    (this.$locals.originalStatus as JournalEntryStatus | undefined) ??
    JournalEntryStatus.DRAFT;

  if (originalStatus === JournalEntryStatus.DRAFT) {
    return;
  }

  const modifiedPaths = this.modifiedPaths();
  const isReversalTransition =
    originalStatus === JournalEntryStatus.POSTED &&
    this.status === JournalEntryStatus.REVERSED &&
    modifiedPaths.every(
      (p) => p === "status" || p === "reversedByEntryId" || p === "updatedAt"
    );

  if (!isReversalTransition) {
    throw new Error(
      "Posted journal entries are immutable. Create a reversal entry instead."
    );
  }
});

export const JournalEntryModel: Model<IJournalEntry> =
  mongoose.models.JournalEntry ??
  mongoose.model<IJournalEntry>("JournalEntry", JournalEntrySchema);
