import type { ClientSession } from "mongoose";
import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { StockMovementModel } from "@/lib/db/models/catalog/inventory-foundation.model";
import { ProductCategoryModel } from "@/lib/db/models/catalog/product-category.model";
import { ProductModel, type IProduct } from "@/lib/db/models/catalog/product.model";
import { UnitOfMeasurementModel } from "@/lib/db/models/catalog/unit.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  AccountType,
  ProductType,
  decimal128ToFixed,
  toDecimal128,
} from "@/lib/db/types";
import { AppError, ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductAccountMappingsSchema,
  updateProductSchema,
} from "@/lib/validation/catalog";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapProduct(doc: IProduct) {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    sku: doc.sku,
    name: doc.name,
    description: doc.description,
    categoryId: doc.categoryId,
    productType: doc.productType,
    unitId: doc.unitId,
    unitOfMeasurement: doc.unitOfMeasurement,
    purchasePrice: decimal128ToFixed(doc.purchasePrice),
    sellingPrice: decimal128ToFixed(doc.sellingPrice),
    currency: doc.currency,
    taxRate: decimal128ToFixed(doc.taxRate),
    isInventoryTracked: doc.isInventoryTracked,
    minimumStockLevel: decimal128ToFixed(doc.minimumStockLevel),
    preferredVendorId: doc.preferredVendorId,
    inventoryAssetAccountId: doc.inventoryAssetAccountId,
    salesRevenueAccountId: doc.salesRevenueAccountId,
    cogsAccountId: doc.cogsAccountId,
    purchaseExpenseAccountId: doc.purchaseExpenseAccountId,
    salesTaxPayableAccountId: doc.salesTaxPayableAccountId,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

async function validateOrgAccountMapping(
  organizationId: string,
  accountId: string,
  expectedType: AccountType,
  fieldName: string,
  session?: ClientSession
) {
  const acc = await AccountModel.findOne({
    _id: accountId,
    organizationId,
    isActive: true,
  })
    .session(session ?? null)
    .lean();

  if (!acc) {
    throw new NotFoundError(
      `Account for "${fieldName}" not found or inactive in this organization.`
    );
  }
  if (acc.type !== expectedType) {
    throw new AppError(
      `Account "${acc.code}" for "${fieldName}" must be of type ${expectedType}.`,
      400,
      "INVALID_ACCOUNT_MAPPING"
    );
  }
}

async function validateProductReferences(
  organizationId: string,
  input: {
    categoryId?: string | null;
    unitId?: string | null;
    preferredVendorId?: string | null;
    inventoryAssetAccountId?: string | null;
    salesRevenueAccountId?: string | null;
    cogsAccountId?: string | null;
    purchaseExpenseAccountId?: string | null;
    salesTaxPayableAccountId?: string | null;
  },
  session?: ClientSession
): Promise<{ resolvedUnitSymbol?: string }> {
  let resolvedUnitSymbol: string | undefined;

  if (input.categoryId) {
    const cat = await ProductCategoryModel.findOne({
      _id: input.categoryId,
      organizationId,
    })
      .select("_id")
      .session(session ?? null)
      .lean();
    if (!cat) {
      throw new NotFoundError(
        "Product category not found in this organization."
      );
    }
  }

  if (input.unitId) {
    const unit = await UnitOfMeasurementModel.findOne({
      _id: input.unitId,
      organizationId,
      isActive: true,
    })
      .select("unitCode symbol")
      .session(session ?? null)
      .lean();
    if (!unit) {
      throw new NotFoundError("Unit not found or inactive in this organization.");
    }
    resolvedUnitSymbol = unit.unitCode;
  }

  if (input.preferredVendorId) {
    const vendor = await VendorModel.findOne({
      _id: input.preferredVendorId,
      organizationId,
    })
      .select("_id")
      .session(session ?? null)
      .lean();
    if (!vendor) {
      throw new NotFoundError(
        "Preferred vendor not found in this organization."
      );
    }
  }

  if (input.inventoryAssetAccountId) {
    await validateOrgAccountMapping(
      organizationId,
      input.inventoryAssetAccountId,
      AccountType.ASSET,
      "inventoryAssetAccountId",
      session
    );
  }
  if (input.salesRevenueAccountId) {
    await validateOrgAccountMapping(
      organizationId,
      input.salesRevenueAccountId,
      AccountType.REVENUE,
      "salesRevenueAccountId",
      session
    );
  }
  if (input.cogsAccountId) {
    await validateOrgAccountMapping(
      organizationId,
      input.cogsAccountId,
      AccountType.EXPENSE,
      "cogsAccountId",
      session
    );
  }
  if (input.purchaseExpenseAccountId) {
    await validateOrgAccountMapping(
      organizationId,
      input.purchaseExpenseAccountId,
      AccountType.EXPENSE,
      "purchaseExpenseAccountId",
      session
    );
  }
  if (input.salesTaxPayableAccountId) {
    await validateOrgAccountMapping(
      organizationId,
      input.salesTaxPayableAccountId,
      AccountType.LIABILITY,
      "salesTaxPayableAccountId",
      session
    );
  }

  return { resolvedUnitSymbol };
}

export async function listProducts(
  userId: string,
  organizationId: string,
  rawQuery: unknown
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  const query = listProductsQuerySchema.parse(rawQuery);
  await connectToDatabase();

  const filter: Record<string, unknown> = { organizationId };
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.productType) filter.productType = query.productType;
  if (query.isActive !== undefined) filter.isActive = query.isActive;
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [{ name: regex }, { sku: regex }];
  }

  const sortDirection = query.sortOrder === "asc" ? 1 : -1;
  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ProductModel.find(filter)
      .sort({ [query.sortBy]: sortDirection, _id: 1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    ProductModel.countDocuments(filter),
  ]);

  return {
    products: docs.map(mapProduct),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getProductById(
  userId: string,
  organizationId: string,
  productId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const doc = await ProductModel.findOne({
    _id: productId,
    organizationId,
  }).lean();

  if (!doc) {
    throw new NotFoundError("Product not found in this organization.");
  }

  return mapProduct(doc);
}

export async function createProduct(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createProductSchema.parse(rawInput);

  if (
    input.productType === ProductType.SERVICE &&
    input.isInventoryTracked === true
  ) {
    throw new AppError(
      "Service items cannot be inventory-tracked.",
      400,
      "SERVICE_CANNOT_TRACK_INVENTORY"
    );
  }

  const isInventoryTracked =
    input.productType === ProductType.SERVICE
      ? false
      : input.isInventoryTracked ?? true;

  await connectToDatabase();

  const duplicate = await ProductModel.findOne({
    organizationId: context.organization.id,
    sku: input.sku,
  })
    .select("_id")
    .lean();

  if (duplicate) {
    throw new ConflictError(
      `Product SKU "${input.sku}" already exists in this organization.`
    );
  }

  const currency = input.currency ?? context.organization.currency;

  const created = await runInTransaction(async (session) => {
    const { resolvedUnitSymbol } = await validateProductReferences(
      context.organization.id,
      input,
      session
    );

    const [product] = await ProductModel.create(
      [
        {
          organizationId: context.organization.id,
          sku: input.sku,
          name: input.name,
          description: input.description ?? null,
          categoryId: input.categoryId ?? null,
          productType: input.productType,
          unitId: input.unitId ?? null,
          unitOfMeasurement:
            input.unitOfMeasurement ??
            resolvedUnitSymbol ??
            (input.productType === ProductType.SERVICE ? "SVC" : "PCS"),
          purchasePrice: toDecimal128(input.purchasePrice),
          sellingPrice: toDecimal128(input.sellingPrice),
          currency,
          taxRate: toDecimal128(input.taxRate),
          isInventoryTracked,
          minimumStockLevel: isInventoryTracked
            ? toDecimal128(input.minimumStockLevel)
            : toDecimal128("0.0000"),
          preferredVendorId: input.preferredVendorId ?? null,
          inventoryAssetAccountId: input.inventoryAssetAccountId ?? null,
          salesRevenueAccountId: input.salesRevenueAccountId ?? null,
          cogsAccountId: input.cogsAccountId ?? null,
          purchaseExpenseAccountId: input.purchaseExpenseAccountId ?? null,
          salesTaxPayableAccountId: input.salesTaxPayableAccountId ?? null,
          isActive: true,
        },
      ],
      { session }
    );

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "product.created",
          entityType: "Product",
          entityId: product._id,
          metadata: {
            sku: product.sku,
            name: product.name,
            productType: product.productType,
          },
        },
      ],
      { session }
    );

    return product.toObject();
  });

  return mapProduct(created);
}

export async function updateProduct(
  userId: string,
  organizationId: string,
  productId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateProductSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await ProductModel.findOne({
    _id: productId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Product not found in this organization.");
  }

  if (
    existing.productType === ProductType.SERVICE &&
    input.isInventoryTracked === true
  ) {
    throw new AppError(
      "Service items cannot be inventory-tracked.",
      400,
      "SERVICE_CANNOT_TRACK_INVENTORY"
    );
  }

  const { resolvedUnitSymbol } = await validateProductReferences(
    context.organization.id,
    input
  );

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.description !== undefined) updates.description = input.description;
  if (input.categoryId !== undefined) updates.categoryId = input.categoryId;
  if (input.unitId !== undefined) updates.unitId = input.unitId;
  if (input.unitOfMeasurement !== undefined) {
    updates.unitOfMeasurement = input.unitOfMeasurement;
  } else if (resolvedUnitSymbol) {
    updates.unitOfMeasurement = resolvedUnitSymbol;
  }
  if (input.purchasePrice !== undefined) {
    updates.purchasePrice = toDecimal128(input.purchasePrice);
  }
  if (input.sellingPrice !== undefined) {
    updates.sellingPrice = toDecimal128(input.sellingPrice);
  }
  if (input.taxRate !== undefined) {
    updates.taxRate = toDecimal128(input.taxRate);
  }
  if (input.isInventoryTracked !== undefined) {
    updates.isInventoryTracked = input.isInventoryTracked;
  }
  if (input.minimumStockLevel !== undefined) {
    updates.minimumStockLevel = toDecimal128(input.minimumStockLevel);
  }
  if (input.preferredVendorId !== undefined) {
    updates.preferredVendorId = input.preferredVendorId;
  }
  if (input.inventoryAssetAccountId !== undefined) {
    updates.inventoryAssetAccountId = input.inventoryAssetAccountId;
  }
  if (input.salesRevenueAccountId !== undefined) {
    updates.salesRevenueAccountId = input.salesRevenueAccountId;
  }
  if (input.cogsAccountId !== undefined) {
    updates.cogsAccountId = input.cogsAccountId;
  }
  if (input.purchaseExpenseAccountId !== undefined) {
    updates.purchaseExpenseAccountId = input.purchaseExpenseAccountId;
  }
  if (input.salesTaxPayableAccountId !== undefined) {
    updates.salesTaxPayableAccountId = input.salesTaxPayableAccountId;
  }
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  const updated = await ProductModel.findOneAndUpdate(
    { _id: productId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action:
      input.isActive === false ? "product.deactivated" : "product.updated",
    entityType: "Product",
    entityId: productId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  if (!updated) {
    throw new NotFoundError("Product not found in this organization.");
  }

  return mapProduct(updated);
}

export async function updateProductAccountMappings(
  userId: string,
  organizationId: string,
  productId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateProductAccountMappingsSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await ProductModel.findOne({
    _id: productId,
    organizationId: context.organization.id,
  })
    .select("_id")
    .lean();

  if (!existing) {
    throw new NotFoundError("Product not found in this organization.");
  }

  await validateProductReferences(context.organization.id, input);

  const updates: Record<string, unknown> = {};
  if (input.inventoryAssetAccountId !== undefined) {
    updates.inventoryAssetAccountId = input.inventoryAssetAccountId;
  }
  if (input.salesRevenueAccountId !== undefined) {
    updates.salesRevenueAccountId = input.salesRevenueAccountId;
  }
  if (input.cogsAccountId !== undefined) {
    updates.cogsAccountId = input.cogsAccountId;
  }
  if (input.purchaseExpenseAccountId !== undefined) {
    updates.purchaseExpenseAccountId = input.purchaseExpenseAccountId;
  }
  if (input.salesTaxPayableAccountId !== undefined) {
    updates.salesTaxPayableAccountId = input.salesTaxPayableAccountId;
  }

  const updated = await ProductModel.findOneAndUpdate(
    { _id: productId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "product.account_mappings_updated",
    entityType: "Product",
    entityId: productId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  if (!updated) {
    throw new NotFoundError("Product not found in this organization.");
  }

  return mapProduct(updated);
}

export async function deleteProduct(
  userId: string,
  organizationId: string,
  productId: string
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );

  await connectToDatabase();

  const existing = await ProductModel.findOne({
    _id: productId,
    organizationId: context.organization.id,
  })
    .select("_id sku")
    .lean();

  if (!existing) {
    throw new NotFoundError("Product not found in this organization.");
  }

  const movementRef = await StockMovementModel.findOne({
    organizationId: context.organization.id,
    productId,
  })
    .select("_id")
    .lean();

  if (movementRef) {
    throw new ConflictError(
      "Product is referenced by inventory movements and cannot be deleted. Deactivate it instead."
    );
  }

  await ProductModel.deleteOne({
    _id: productId,
    organizationId: context.organization.id,
  });

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: "product.deleted",
    entityType: "Product",
    entityId: productId,
    metadata: { sku: existing.sku },
  });

  return { deleted: true, id: productId };
}
