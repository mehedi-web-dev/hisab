import "dotenv/config";
import { Pool } from "pg";
import mongoose from "mongoose";
import { connectToDatabase } from "../src/lib/db/mongodb";
import { AuditLogModel } from "../src/lib/db/models/audit-log.model";
import { InvitationModel } from "../src/lib/db/models/invitation.model";
import { MembershipModel } from "../src/lib/db/models/membership.model";
import { OrganizationModel } from "../src/lib/db/models/organization.model";
import {
  FeatureLimitModel,
  SubscriptionModel,
  SubscriptionPlanModel,
} from "../src/lib/db/models/subscription.model";
import { UserModel } from "../src/lib/db/models/user.model";
import { toDecimal128 } from "../src/lib/db/types";

/**
 * Idempotent migration script: copies existing PostgreSQL Phase 1 records into MongoDB Atlas
 * while preserving UUID identifiers, password hashes, memberships, subscriptions, and audit logs.
 *
 * Requires both DATABASE_URL (source PostgreSQL) and MONGODB_URI (target MongoDB Atlas).
 */
async function migratePostgresToMongo() {
  const pgUrl = process.env.DATABASE_URL;
  const mongoUrl = process.env.MONGODB_URI;

  if (!pgUrl || !mongoUrl) {
    throw new Error("Both DATABASE_URL and MONGODB_URI must be set.");
  }

  const pool = new Pool({ connectionString: pgUrl });
  await connectToDatabase();

  try {
    const users = await pool.query(`SELECT * FROM "User"`);
    for (const row of users.rows) {
      await UserModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            name: row.name,
            email: row.email,
            emailVerified: row.emailVerified,
            image: row.image,
            passwordHash: row.passwordHash,
            isSuperAdmin: row.isSuperAdmin,
            preferredLocale: row.preferredLocale,
            activeOrganizationId: row.activeOrganizationId,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const orgs = await pool.query(`SELECT * FROM "Organization"`);
    for (const row of orgs.rows) {
      await OrganizationModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            name: row.name,
            slug: row.slug,
            currency: row.currency,
            fiscalYearStartMonth: row.fiscalYearStartMonth,
            timezone: row.timezone,
            locale: row.locale,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const memberships = await pool.query(`SELECT * FROM "Membership"`);
    for (const row of memberships.rows) {
      await MembershipModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            userId: row.userId,
            organizationId: row.organizationId,
            role: row.role,
            isActive: row.isActive,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const plans = await pool.query(`SELECT * FROM "SubscriptionPlan"`);
    for (const row of plans.rows) {
      await SubscriptionPlanModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            code: row.code,
            name: row.name,
            description: row.description,
            monthlyPrice: toDecimal128(row.monthlyPrice),
            annualPrice: toDecimal128(row.annualPrice),
            currency: row.currency,
            isActive: row.isActive,
            sortOrder: row.sortOrder,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const limits = await pool.query(`SELECT * FROM "FeatureLimit"`);
    for (const row of limits.rows) {
      await FeatureLimitModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            planId: row.planId,
            featureKey: row.featureKey,
            limitValue: row.limitValue,
            isEnabled: row.isEnabled,
            description: row.description,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const subs = await pool.query(`SELECT * FROM "Subscription"`);
    for (const row of subs.rows) {
      await SubscriptionModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            organizationId: row.organizationId,
            planId: row.planId,
            status: row.status,
            billingCycle: row.billingCycle,
            trialEndsAt: row.trialEndsAt,
            currentPeriodStart: row.currentPeriodStart,
            currentPeriodEnd: row.currentPeriodEnd,
            canceledAt: row.canceledAt,
            externalProvider: row.externalProvider,
            externalSubscriptionId: row.externalSubscriptionId,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const invites = await pool.query(`SELECT * FROM "Invitation"`);
    for (const row of invites.rows) {
      await InvitationModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            organizationId: row.organizationId,
            email: row.email,
            role: row.role,
            tokenHash: row.tokenHash,
            status: row.status,
            invitedById: row.invitedById,
            expiresAt: row.expiresAt,
            acceptedAt: row.acceptedAt,
            createdAt: row.createdAt,
            updatedAt: row.updatedAt,
          },
        },
        { upsert: true }
      );
    }

    const logs = await pool.query(`SELECT * FROM "AuditLog"`);
    for (const row of logs.rows) {
      await AuditLogModel.updateOne(
        { _id: row.id },
        {
          $setOnInsert: { _id: row.id },
          $set: {
            organizationId: row.organizationId,
            actorUserId: row.actorUserId,
            action: row.action,
            entityType: row.entityType,
            entityId: row.entityId,
            metadata: row.metadata,
            ipAddress: row.ipAddress,
            userAgent: row.userAgent,
            createdAt: row.createdAt,
          },
        },
        { upsert: true }
      );
    }

    console.log(
      `Migrated ${users.rowCount} users, ${orgs.rowCount} orgs, ${memberships.rowCount} memberships, ${subs.rowCount} subscriptions, ${logs.rowCount} audit logs.`
    );
  } finally {
    await pool.end();
    await mongoose.disconnect();
  }
}

migratePostgresToMongo().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
