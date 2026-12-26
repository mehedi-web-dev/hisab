import type { ClientSession } from "mongoose";
import { connectToDatabase } from "@/lib/db/mongodb";
import { ProductModel } from "@/lib/db/models/catalog/product.model";
import { UnitOfMeasurementModel } from "@/lib/db/models/catalog/unit.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { ConflictError, NotFoundError } from "@/lib/security/errors";
import { createUnitSchema, updateUnitSchema } from "@/lib/validation/catalog";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

export const DEFAULT_UNITS = [
  { unitCode: "PCS", name: "Piece", symbol: "pc", decimalPrecision: 0, isSystem: true },
  { unitCode: "BOX", name: "Box", symbol: "box", decimalPrecision: 0, isSystem: true },
  { unitCode: "KG", name: "Kilogram", symbol: "kg", decimalPrecision: 3, isSystem: true },
  { unitCode: "G", name: "Gram", symbol: "g", decimalPrecision: 2, isSystem: true },
  { unitCode: "L", name: "Liter", symbol: "L", decimalPrecision: 3, isSystem: true },
  { unitCode: "M", name: "Meter", symbol: "m", decimalPrecision: 2, isSystem: true },
  { unitCode: "HR", name: "Hour", symbol: "hr", decimalPrecision: 2, isSystem: true },
  { unitCode: "SVC", name: "Service", symbol: "svc", decimalPrecision: 0, isSystem: true },
];

export async function ensureDefaultUnitsForOrganization(
  organizationId: string,
  session?: ClientSession
): Promise<void> {
  await connectToDatabase();
  const count = await UnitOfMeasurementModel.countDocuments({
    organizationId,
  }).session(session ?? null);

  if (count === 0) {
    await UnitOfMeasurementModel.create(
      DEFAULT_UNITS.map((u) => ({
        organizationId,
        ...u,
        isActive: true,
      })),
      { session, ordered: true }
    );
  }
}

export async function listUnits(userId: string, organizationId: string) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await ensureDefaultUnitsForOrganization(organizationId);

  const units = await UnitOfMeasurementModel.find({ organizationId })
    .sort({ unitCode: 1 })
    .lean();

  return units.map((u) => ({
    id: u._id,
    organizationId: u.organizationId,
    unitCode: u.unitCode,
    name: u.name,
    symbol: u.symbol,
    decimalPrecision: u.decimalPrecision,
    isSystem: u.isSystem,
    isActive: u.isActive,
  }));
}

export async function createUnit(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createUnitSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await UnitOfMeasurementModel.findOne({
    organizationId: context.organization.id,
    unitCode: input.unitCode,
  })
    .select("_id")
    .lean();

  if (existing) {
    throw new ConflictError(
      `Unit code "${input.unitCode}" already exists in this organization.`
    );
  }

  const unit = await UnitOfMeasurementModel.create({
    organizationId: context.organization.id,
    unitCode: input.unitCode,
    name: input.name,
    symbol: input.symbol,
    decimalPrecision: input.decimalPrecision,
    isSystem: false,
    isActive: true,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "unit.created",
    entityType: "UnitOfMeasurement",
    entityId: unit._id,
    metadata: { unitCode: unit.unitCode, name: unit.name },
  });

  return {
    id: unit._id,
    organizationId: unit.organizationId,
    unitCode: unit.unitCode,
    name: unit.name,
    symbol: unit.symbol,
    decimalPrecision: unit.decimalPrecision,
    isSystem: unit.isSystem,
    isActive: unit.isActive,
  };
}

export async function updateUnit(
  userId: string,
  organizationId: string,
  unitId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateUnitSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await UnitOfMeasurementModel.findOne({
    _id: unitId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Unit not found in this organization.");
  }

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.symbol !== undefined) updates.symbol = input.symbol;
  if (input.decimalPrecision !== undefined) {
    updates.decimalPrecision = input.decimalPrecision;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  const updated = await UnitOfMeasurementModel.findOneAndUpdate(
    { _id: unitId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "unit.updated",
    entityType: "UnitOfMeasurement",
    entityId: unitId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  return updated
    ? {
        id: updated._id,
        organizationId: updated.organizationId,
        unitCode: updated.unitCode,
        name: updated.name,
        symbol: updated.symbol,
        decimalPrecision: updated.decimalPrecision,
        isSystem: updated.isSystem,
        isActive: updated.isActive,
      }
    : null;
}

export async function deleteUnit(
  userId: string,
  organizationId: string,
  unitId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );

  await connectToDatabase();

  const existing = await UnitOfMeasurementModel.findOne({
    _id: unitId,
    organizationId: context.organization.id,
  })
    .select("_id unitCode symbol isSystem")
    .lean();

  if (!existing) {
    throw new NotFoundError("Unit not found in this organization.");
  }

  if (existing.isSystem) {
    throw new ConflictError(
      "System units cannot be deleted. Deactivate it instead."
    );
  }

  const productRef = await ProductModel.findOne({
    organizationId: context.organization.id,
    $or: [
      { unitId },
      { unitOfMeasurement: existing.symbol },
      { unitOfMeasurement: existing.unitCode },
    ],
  })
    .select("_id")
    .lean();

  if (productRef) {
    throw new ConflictError(
      "Unit is referenced by existing products and cannot be deleted. Deactivate it instead."
    );
  }

  await UnitOfMeasurementModel.deleteOne({
    _id: unitId,
    organizationId: context.organization.id,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "unit.deleted",
    entityType: "UnitOfMeasurement",
    entityId: unitId,
    metadata: { unitCode: existing.unitCode },
  });

  return { deleted: true, id: unitId };
}
