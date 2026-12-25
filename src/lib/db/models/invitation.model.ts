import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { InvitationStatus, OrganizationRole } from "@/lib/db/types";

export interface IInvitation {
  _id: string;
  organizationId: string;
  email: string;
  role: OrganizationRole;
  tokenHash: string;
  status: InvitationStatus;
  invitedById: string;
  expiresAt: Date;
  acceptedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const InvitationSchema = new Schema<IInvitation>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true, index: true },
    role: {
      type: String,
      enum: Object.values(OrganizationRole),
      default: OrganizationRole.STAFF,
      required: true,
    },
    tokenHash: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: Object.values(InvitationStatus),
      default: InvitationStatus.PENDING,
      index: true,
    },
    invitedById: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    acceptedAt: { type: Date, default: null },
  },
  {
    collection: "invitations",
    timestamps: true,
  }
);

InvitationSchema.index({ organizationId: 1, email: 1, status: 1 });

export const InvitationModel: Model<IInvitation> =
  mongoose.models.Invitation ??
  mongoose.model<IInvitation>("Invitation", InvitationSchema);
