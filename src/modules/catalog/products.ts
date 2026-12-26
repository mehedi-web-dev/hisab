import type { ClientSession } from "mongoose";
import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { AccountModel } from "@/lib/db/models/accounting/account.model";
import { JournalEntryModel } from "@/lib/db/models/accounting/journal-entry.model";
import { JournalLineModel } from "@/lib/db/models/accounting/journal-line.model";
import { OrganizationAccountingSettingsModel } from "@/lib/db/models/accounting/organization-accounting-settings.model";
import {
  InventoryLocationModel,
  StockMovementModel,
} from "@/lib/db/models/catalog/inventory-foundation.model";
import { ProductCategoryModel } from "@/lib/db/models/catalog/product-category.model";
import { ProductModel, type IProduct } from "@/lib/db/models/catalog/product.model";
import { UnitOfMeasurementModel } from "@/lib/db/models/catalog/unit.model";
import { VendorModel } from "@/lib/db/models/parties/vendor.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  AccountType,
  InventoryValuationMethod,
  JournalEntryStatus,
  JournalEntryType,
  ProductType,
  StockMovementType,
  decimal128ToFixed,
  minorUnitsToDecimal128,
  parseDecimalToMinorUnits,
  toDecimal128,
} from "@/lib/db/types";
import { AppError, ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createProductSchema,
  listProductsQuerySchema,
  updateProductSchema,
} from "@/lib/validation/catalog";
import { resolveOpenFiscalPeriodForDate } from "@/modules/accounting/fiscal-periods";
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

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    ProductModel.find(filter)
      .sort({ name: 1, createdAt: -1 })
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

  const openingQtyUnits = parseDecimalToMinorUnits(input.openingStockQuantity);
  if (openingQtyUnits > BigInt(0) && !isInventoryTracked) {
    throw new AppError(
      "Opening stock can only be recorded for inventory-tracked products.",
      400,
      "NON_INVENTORY_OPENING_STOCK"
    );
  }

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

    // Atomic opening stock & GL Inventory Asset reconciliation
    if (openingQtyUnits > BigInt(0)) {
      const unitCostUnits = parseDecimalToMinorUnits(input.purchasePrice);
      const totalCostUnits =
        (openingQtyUnits * unitCostUnits) / BigInt(10000);
      const movementDate = input.openingStockDate ?? new Date();

      let location = await InventoryLocationModel.findOne({
        organizationId: context.organization.id,
        isDefault: true,
      })
        .session(session)
        .lean();

      if (!location) {
        const [createdLoc] = await InventoryLocationModel.create(
          [
            {
              organizationId: context.organization.id,
              locationCode: "MAIN",
              name: "Main Warehouse",
              isDefault: true,
              isActive: true,
            },
          ],
          { session }
        );
        location = createdLoc.toObject();
      }

      let journalEntryId: string | null = null;
      if (totalCostUnits > BigInt(0)) {
        const fiscalPeriod = await resolveOpenFiscalPeriodForDate(
          context.organization.id,
          movementDate,
          session
        );

        const [inventoryAccount, openingEquityAccount] = await Promise.all([
          input.inventoryAssetAccountId
            ? AccountModel.findOne({
                _id: input.inventoryAssetAccountId,
                organizationId: context.organization.id,
                isActive: true,
              })
                .session(session)
                .lean()
            : AccountModel.findOne({
                organizationId: context.organization.id,
                isActive: true,
                $or: [{ code: "1200" }, { subcategory: "INVENTORY" }],
              })
                .session(session)
                .lean(),
          AccountModel.findOne({
            organizationId: context.organization.id,
            isActive: true,
            $or: [{ code: "3900" }, { subcategory: "OPENING_BALANCE" }],
          })
            .session(session)
            .lean(),
        ]);

        if (!inventoryAccount || !openingEquityAccount) {
          throw new NotFoundError(
            "Inventory Asset (1200) or Opening Balance Equity (3900) account not found in organization."
          );
        }

        const settings =
          await OrganizationAccountingSettingsModel.findOneAndUpdate(
            { organizationId: context.organization.id },
            { $inc: { nextEntryNumber: 1 } },
            { session, upsert: true, returnDocument: "before" }
          ).lean();

        const seq = settings?.nextEntryNumber ?? 1;
        const prefix = settings?.entryNumberPrefix ?? "JE-";
        const entryNumber = `${prefix}INV-OB-${String(seq).padStart(5, "0")}`;
        const totalDecimal = minorUnitsToDecimal128(totalCostUnits);
        const zeroDecimal = toDecimal128("0.0000");

        const [entry] = await JournalEntryModel.create(
          [
            {
              organizationId: context.organization.id,
              entryNumber,
              entryType: JournalEntryType.OPENING_BALANCE,
              entryDate: movementDate,
              fiscalPeriodId: fiscalPeriod._id,
              description: `Opening Stock — ${product.sku} (${product.name})`,
              reference: product.sku,
              status: JournalEntryStatus.POSTED,
              totalDebit: totalDecimal,
              totalCredit: totalDecimal,
              idempotencyKey: input.idempotencyKey ?? null,
              postedAt: new Date(),
              postedByUserId: userId,
              createdByUserId: userId,
            },
          ],
          { session }
        );

        await JournalLineModel.create(
          [
            {
              organizationId: context.organization.id,
              journalEntryId: entry._id,
              accountId: inventoryAccount._id,
              lineNumber: 1,
              description: `Opening Stock: ${product.sku}`,
              debit: totalDecimal,
              credit: zeroDecimal,
              currency,
            },
            {
              organizationId: context.organization.id,
              journalEntryId: entry._id,
              accountId: openingEquityAccount._id,
              lineNumber: 2,
              description: `Opening Stock: ${product.sku}`,
              debit: zeroDecimal,
              credit: totalDecimal,
              currency,
            },
          ],
          { session, ordered: true }
        );

        journalEntryId = entry._id;
      }

      await StockMovementModel.create(
        [
          {
            organizationId: context.organization.id,
            productId: product._id,
            locationId: location._id,
            movementType: StockMovementType.OPENING_STOCK,
            quantity: minorUnitsToDecimal128(openingQtyUnits),
            unitCost: minorUnitsToDecimal128(unitCostUnits),
            totalCost: minorUnitsToDecimal128(totalCostUnits),
            valuationMethod: InventoryValuationMethod.WEIGHTED_AVERAGE,
            journalEntryId,
            referenceType: "Product",
            referenceId: product._id,
            movementDate,
            createdByUserId: userId,
          },
        ],
        { session }
      );
    }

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
