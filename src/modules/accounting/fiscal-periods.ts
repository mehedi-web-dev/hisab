import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { FiscalPeriodModel } from "@/lib/db/models/accounting/fiscal-period.model";
import { OrganizationModel } from "@/lib/db/models/organization.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { FiscalPeriodStatus } from "@/lib/db/types";
import {
  AppError,
  ConflictError,
  NotFoundError,
} from "@/lib/security/errors";
import { createFiscalPeriodSchema } from "@/lib/validation/accounting";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

/**
 * Computes the fiscal year and period bounds for a given date using `fiscalYearStartMonth` (1..12).
 */
export function getFiscalYearWindowForDate(
  date: Date,
  fiscalYearStartMonth: number
): { fiscalYear: number; startDate: Date; endDate: Date } {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1; // 1..12

  const startYear = month >= fiscalYearStartMonth ? year : year - 1;
  const startDate = new Date(
    Date.UTC(startYear, fiscalYearStartMonth - 1, 1, 0, 0, 0, 0)
  );
  const endDate = new Date(
    Date.UTC(startYear + 1, fiscalYearStartMonth - 1, 0, 23, 59, 59, 999)
  );
  const fiscalYear =
    fiscalYearStartMonth === 1 ? startYear : startYear + 1;

  return { fiscalYear, startDate, endDate };
}

/**
 * Ensures an OPEN fiscal period exists for `date` inside `organizationId`.
 * Rejects posting if the covering period is CLOSED or LOCKED.
 */
export async function resolveOpenFiscalPeriodForDate(
  organizationId: string,
  date: Date,
  session?: ClientSession
) {
  await connectToDatabase();

  const existing = await FiscalPeriodModel.findOne({
    organizationId,
    startDate: { $lte: date },
    endDate: { $gte: date },
  })
    .sort({ periodNumber: -1 })
    .session(session ?? null)
    .lean();

  if (existing) {
    if (existing.status !== FiscalPeriodStatus.OPEN) {
      throw new AppError(
        `Fiscal period "${existing.name}" is ${existing.status}. Posting is not allowed.`,
        400,
        "FISCAL_PERIOD_CLOSED"
      );
    }
    return existing;
  }

  const org = await OrganizationModel.findById(organizationId)
    .select("fiscalYearStartMonth")
    .session(session ?? null)
    .lean();

  const startMonth = org?.fiscalYearStartMonth ?? 7;
  const window = getFiscalYearWindowForDate(date, startMonth);

  const [created] = await FiscalPeriodModel.create(
    [
      {
        organizationId,
        fiscalYear: window.fiscalYear,
        periodNumber: 0,
        name: `FY ${window.fiscalYear}`,
        startDate: window.startDate,
        endDate: window.endDate,
        status: FiscalPeriodStatus.OPEN,
      },
    ],
    { session }
  );

  return created.toObject();
}

export async function listFiscalPeriods(
  userId: string,
  organizationId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const periods = await FiscalPeriodModel.find({ organizationId })
    .sort({ fiscalYear: -1, periodNumber: 1 })
    .lean();

  return periods.map((p) => ({
    id: p._id,
    organizationId: p.organizationId,
    fiscalYear: p.fiscalYear,
    periodNumber: p.periodNumber,
    name: p.name,
    startDate: p.startDate,
    endDate: p.endDate,
    status: p.status,
    closedAt: p.closedAt,
    reopenedAt: p.reopenedAt,
  }));
}

export async function createFiscalPeriod(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );
  const input = createFiscalPeriodSchema.parse(rawInput);

  if (input.startDate >= input.endDate) {
    throw new AppError("startDate must be before endDate.", 400, "INVALID_PERIOD_DATES");
  }

  await connectToDatabase();

  const duplicate = await FiscalPeriodModel.findOne({
    organizationId: context.organization.id,
    fiscalYear: input.fiscalYear,
    periodNumber: input.periodNumber,
  })
    .select("_id")
    .lean();

  if (duplicate) {
    throw new ConflictError("Fiscal period already exists for this year and period number.");
  }

  const period = await FiscalPeriodModel.create({
    organizationId: context.organization.id,
    fiscalYear: input.fiscalYear,
    periodNumber: input.periodNumber,
    name: input.name,
    startDate: input.startDate,
    endDate: input.endDate,
    status: FiscalPeriodStatus.OPEN,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "fiscal_period.created",
    entityType: "FiscalPeriod",
    entityId: period._id,
    metadata: { name: period.name, fiscalYear: period.fiscalYear },
  });

  return {
    id: period._id,
    organizationId: period.organizationId,
    fiscalYear: period.fiscalYear,
    periodNumber: period.periodNumber,
    name: period.name,
    startDate: period.startDate,
    endDate: period.endDate,
    status: period.status,
  };
}

export async function closeFiscalPeriod(
  userId: string,
  organizationId: string,
  periodId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );
  await connectToDatabase();

  const period = await FiscalPeriodModel.findOne({
    _id: periodId,
    organizationId: context.organization.id,
  }).lean();

  if (!period) {
    throw new NotFoundError("Fiscal period not found in this organization.");
  }

  if (period.status === FiscalPeriodStatus.LOCKED) {
    throw new AppError("Locked fiscal periods cannot be modified.", 400, "FISCAL_PERIOD_LOCKED");
  }

  const updated = await FiscalPeriodModel.findOneAndUpdate(
    { _id: periodId, organizationId: context.organization.id },
    {
      $set: {
        status: FiscalPeriodStatus.CLOSED,
        closedAt: new Date(),
        closedByUserId: userId,
      },
    },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "fiscal_period.closed",
    entityType: "FiscalPeriod",
    entityId: periodId,
  });

  return updated
    ? {
        id: updated._id,
        status: updated.status,
        closedAt: updated.closedAt,
      }
    : null;
}

export async function reopenFiscalPeriod(
  userId: string,
  organizationId: string,
  periodId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:approve",
    organizationId
  );
  await connectToDatabase();

  const period = await FiscalPeriodModel.findOne({
    _id: periodId,
    organizationId: context.organization.id,
  }).lean();

  if (!period) {
    throw new NotFoundError("Fiscal period not found in this organization.");
  }

  if (period.status === FiscalPeriodStatus.LOCKED) {
    throw new AppError("Locked fiscal periods cannot be reopened.", 400, "FISCAL_PERIOD_LOCKED");
  }

  const updated = await FiscalPeriodModel.findOneAndUpdate(
    { _id: periodId, organizationId: context.organization.id },
    {
      $set: {
        status: FiscalPeriodStatus.OPEN,
        reopenedAt: new Date(),
        reopenedByUserId: userId,
      },
    },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "fiscal_period.reopened",
    entityType: "FiscalPeriod",
    entityId: periodId,
  });

  return updated
    ? {
        id: updated._id,
        status: updated.status,
        reopenedAt: updated.reopenedAt,
      }
    : null;
}
