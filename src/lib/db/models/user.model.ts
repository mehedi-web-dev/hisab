import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IUser {
  _id: string;
  name: string | null;
  email: string;
  emailVerified: Date | null;
  image: string | null;
  passwordHash: string | null;
  isSuperAdmin: boolean;
  preferredLocale: string;
  activeOrganizationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    name: { type: String, default: null },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Date, default: null },
    image: { type: String, default: null },
    passwordHash: { type: String, default: null },
    isSuperAdmin: { type: Boolean, default: false },
    preferredLocale: { type: String, default: "en" },
    activeOrganizationId: { type: String, default: null, index: true },
  },
  {
    collection: "users",
    timestamps: true,
  }
);

export const UserModel: Model<IUser> =
  mongoose.models.User ?? mongoose.model<IUser>("User", UserSchema);
