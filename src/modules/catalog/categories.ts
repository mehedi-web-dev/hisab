import { connectToDatabase } from "@/lib/db/mongodb";
import { ProductCategoryModel } from "@/lib/db/models/catalog/product-category.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import { AppError, ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createCategorySchema,
  updateCategorySchema,
} from "@/lib/validation/catalog";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

/**
 * Walks ancestor chain to detect self or circular parent-child category references.
 */
async function assertNoCircularCategoryReference(
  organizationId: string,
  categoryId: string,
  proposedParentId: string
): Promise<void> {
  if (categoryId === proposedParentId) {
    throw new AppError(
      "A category cannot be its own parent.",
      400,
      "CIRCULAR_CATEGORY_REFERENCE"
    );
  }

  let currentId: string | null = proposedParentId;
  const visited = new Set<string>([categoryId]);

  while (currentId) {
    if (visited.has(currentId)) {
      throw new AppError(
        "Circular category hierarchy detected.",
        400,
        "CIRCULAR_CATEGORY_REFERENCE"
      );
    }
    visited.add(currentId);

    const parent: { parentCategoryId: string | null } | null =
      await ProductCategoryModel.findOne({
        _id: currentId,
        organizationId,
      })
        .select("parentCategoryId")
        .lean();

    if (!parent) {
      throw new NotFoundError(
        "Parent category not found in this organization."
      );
    }

    currentId = parent.parentCategoryId;
  }
}

export async function listCategories(userId: string, organizationId: string) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const categories = await ProductCategoryModel.find({ organizationId })
    .sort({ categoryCode: 1 })
    .lean();

  return categories.map((c) => ({
    id: c._id,
    organizationId: c.organizationId,
    categoryCode: c.categoryCode,
    name: c.name,
    description: c.description,
    parentCategoryId: c.parentCategoryId,
    isActive: c.isActive,
    createdAt: c.createdAt,
  }));
}

export async function getCategoryById(
  userId: string,
  organizationId: string,
  categoryId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const cat = await ProductCategoryModel.findOne({
    _id: categoryId,
    organizationId,
  }).lean();

  if (!cat) {
    throw new NotFoundError("Product category not found in this organization.");
  }

  return {
    id: cat._id,
    organizationId: cat.organizationId,
    categoryCode: cat.categoryCode,
    name: cat.name,
    description: cat.description,
    parentCategoryId: cat.parentCategoryId,
    isActive: cat.isActive,
    createdAt: cat.createdAt,
  };
}

export async function createCategory(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createCategorySchema.parse(rawInput);

  await connectToDatabase();

  const duplicate = await ProductCategoryModel.findOne({
    organizationId: context.organization.id,
    categoryCode: input.categoryCode,
  })
    .select("_id")
    .lean();

  if (duplicate) {
    throw new ConflictError(
      `Category code "${input.categoryCode}" already exists in this organization.`
    );
  }

  if (input.parentCategoryId) {
    const parent = await ProductCategoryModel.findOne({
      _id: input.parentCategoryId,
      organizationId: context.organization.id,
    })
      .select("_id")
      .lean();
    if (!parent) {
      throw new NotFoundError(
        "Parent category not found in this organization."
      );
    }
  }

  const created = await ProductCategoryModel.create({
    organizationId: context.organization.id,
    categoryCode: input.categoryCode,
    name: input.name,
    description: input.description ?? null,
    parentCategoryId: input.parentCategoryId ?? null,
    isActive: true,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "product_category.created",
    entityType: "ProductCategory",
    entityId: created._id,
    metadata: { categoryCode: created.categoryCode, name: created.name },
  });

  return {
    id: created._id,
    organizationId: created.organizationId,
    categoryCode: created.categoryCode,
    name: created.name,
    description: created.description,
    parentCategoryId: created.parentCategoryId,
    isActive: created.isActive,
  };
}

export async function updateCategory(
  userId: string,
  organizationId: string,
  categoryId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateCategorySchema.parse(rawInput);

  await connectToDatabase();

  const existing = await ProductCategoryModel.findOne({
    _id: categoryId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Product category not found in this organization.");
  }

  if (input.parentCategoryId) {
    await assertNoCircularCategoryReference(
      context.organization.id,
      categoryId,
      input.parentCategoryId
    );
  }

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.parentCategoryId !== undefined) {
    updates.parentCategoryId = input.parentCategoryId;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  const updated = await ProductCategoryModel.findOneAndUpdate(
    { _id: categoryId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "product_category.updated",
    entityType: "ProductCategory",
    entityId: categoryId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  return updated
    ? {
        id: updated._id,
        organizationId: updated.organizationId,
        categoryCode: updated.categoryCode,
        name: updated.name,
        description: updated.description,
        parentCategoryId: updated.parentCategoryId,
        isActive: updated.isActive,
      }
    : null;
}
