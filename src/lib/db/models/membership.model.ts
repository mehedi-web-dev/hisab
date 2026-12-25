import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import { OrganizationRole } from "@/lib/db/types";

export interface IMembership {
  _id: string;
  userId: string;
  organizationId: string;
  role: OrganizationRole;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const MembershipSchema = new Schema<IMembership>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    userId: { type: String, required: true, index: true },
    organizationId: { type: String, required: true, index: true },
    role: {
      type: String,
      enum: Object.values(OrganizationRole),
      default: OrganizationRole.VIEWER,
      required: true,
    },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "memberships",
    timestamps: true,
  }
);

MembershipSchema.index({ userId: 1, organizationId: 1 }, { unique: true });
MembershipSchema.index({ organizationId: 1, role: 1 });
MembershipSchema.index({ organizationId: 1, isActive: 1 });

export const MembershipModel: Model<IMembership> =
  mongoose.models.Membership ??
  mongoose.model<IMembership>("Membership", MembershipSchema);
