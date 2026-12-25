import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IAuthAccount {
  _id: string;
  userId: string;
  type: string;
  provider: string;
  providerAccountId: string;
  refresh_token?: string | null;
  access_token?: string | null;
  expires_at?: number | null;
  token_type?: string | null;
  scope?: string | null;
  id_token?: string | null;
  session_state?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const AuthAccountSchema = new Schema<IAuthAccount>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    userId: { type: String, required: true, index: true },
    type: { type: String, required: true },
    provider: { type: String, required: true },
    providerAccountId: { type: String, required: true },
    refresh_token: { type: String, default: null },
    access_token: { type: String, default: null },
    expires_at: { type: Number, default: null },
    token_type: { type: String, default: null },
    scope: { type: String, default: null },
    id_token: { type: String, default: null },
    session_state: { type: String, default: null },
  },
  {
    collection: "auth_accounts",
    timestamps: true,
  }
);

AuthAccountSchema.index(
  { provider: 1, providerAccountId: 1 },
  { unique: true }
);

export const AuthAccountModel: Model<IAuthAccount> =
  mongoose.models.AuthAccount ??
  mongoose.model<IAuthAccount>("AuthAccount", AuthAccountSchema);

export interface IAuthSession {
  _id: string;
  sessionToken: string;
  userId: string;
  expires: Date;
  createdAt: Date;
  updatedAt: Date;
}

const AuthSessionSchema = new Schema<IAuthSession>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    sessionToken: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    expires: { type: Date, required: true },
  },
  {
    collection: "auth_sessions",
    timestamps: true,
  }
);

export const AuthSessionModel: Model<IAuthSession> =
  mongoose.models.AuthSession ??
  mongoose.model<IAuthSession>("AuthSession", AuthSessionSchema);

export interface IVerificationToken {
  _id: string;
  identifier: string;
  token: string;
  expires: Date;
}

const VerificationTokenSchema = new Schema<IVerificationToken>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    identifier: { type: String, required: true },
    token: { type: String, required: true },
    expires: { type: Date, required: true },
  },
  {
    collection: "verification_tokens",
  }
);

VerificationTokenSchema.index({ identifier: 1, token: 1 }, { unique: true });

export const VerificationTokenModel: Model<IVerificationToken> =
  mongoose.models.VerificationToken ??
  mongoose.model<IVerificationToken>(
    "VerificationToken",
    VerificationTokenSchema
  );
