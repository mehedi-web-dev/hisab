import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  AccountType,
  OrganizationRole,
  ProductType,
  toDecimal128,
} from "@/lib/db/types";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/security/errors";

const {
  mockSession,
  mockRequireOrgPermission,
  mockProductModel,
  mockCategoryModel,
  mockUnitModel,
  mockVendorModel,
  mockAccountModel,
  mockLocationModel,
  mockStockMovementModel,
  mockFiscalPeriodModel,
  mockJournalEntryModel,
  mockJournalLineModel,
  mockSettingsModel,
  mockAuditLogModel,
} = vi.hoisted(() => ({
  mockSession: { id: "catalog-tx-session" },
  mockRequireOrgPermission: vi.fn(),
  mockProductModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    countDocuments: vi.fn(),
    create: vi.fn(),
  },
  mockCategoryModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    create: vi.fn(),
  },
  mockUnitModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    countDocuments: vi.fn(),
    create: vi.fn(),
  },
  mockVendorModel: { findOne: vi.fn() },
  mockAccountModel: { findOne: vi.fn() },
  mockLocationModel: { findOne: vi.fn(), create: vi.fn() },
  mockStockMovementModel: { create: vi.fn() },
  mockFiscalPeriodModel: { findOne: vi.fn() },
  mockJournalEntryModel: { create: vi.fn() },
  mockJournalLineModel: { create: vi.fn() },
  mockSettingsModel: { findOneAndUpdate: vi.fn() },
  mockAuditLogModel: { create: vi.fn() },
}));

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
  runInTransaction: vi.fn(
    async (fn: (session: typeof mockSession) => Promise<unknown>) => fn(mockSession)
  ),
}));
vi.mock("@/modules/organizations/tenant", () => ({
  requireOrganizationPermission: mockRequireOrgPermission,
}));
vi.mock("@/lib/db/models/catalog/product.model", () => ({
  ProductModel: mockProductModel,
}));
vi.mock("@/lib/db/models/catalog/product-category.model", () => ({
  ProductCategoryModel: mockCategoryModel,
}));
vi.mock("@/lib/db/models/catalog/unit.model", () => ({
  UnitOfMeasurementModel: mockUnitModel,
}));
vi.mock("@/lib/db/models/catalog/inventory-foundation.model", () => ({
  InventoryLocationModel: mockLocationModel,
  StockMovementModel: mockStockMovementModel,
}));
vi.mock("@/lib/db/models/parties/vendor.model", () => ({
  VendorModel: mockVendorModel,
}));
vi.mock("@/lib/db/models/accounting/account.model", () => ({
  AccountModel: mockAccountModel,
}));
vi.mock("@/lib/db/models/accounting/fiscal-period.model", () => ({
  FiscalPeriodModel: mockFiscalPeriodModel,
}));
vi.mock("@/lib/db/models/accounting/journal-entry.model", () => ({
  JournalEntryModel: mockJournalEntryModel,
}));
vi.mock("@/lib/db/models/accounting/journal-line.model", () => ({
  JournalLineModel: mockJournalLineModel,
}));
vi.mock("@/lib/db/models/accounting/organization-accounting-settings.model", () => ({
  OrganizationAccountingSettingsModel: mockSettingsModel,
}));
vi.mock("@/lib/db/models/audit-log.model", () => ({
  AuditLogModel: mockAuditLogModel,
}));

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const CAT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CAT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VEND_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const ACC_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const PROD_ID = "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee";

function makeContext(role = OrganizationRole.OWNER) {
  return {
    userId: USER_ID,
    role,
    organization: {
      id: ORG_ID,
      name: "Test Org",
      slug: "test-org",
      currency: "BDT",
      fiscalYearStartMonth: 7,
      timezone: "Asia/Dhaka",
      locale: "en",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };
}

describe("Phase 3.4 Products, Categories, Units & Inventory Foundation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireOrgPermission.mockResolvedValue(makeContext());
  });

  it("prevents duplicate SKU and enforces SERVICE non-inventory rules", async () => {
    const { createProduct } = await import("@/modules/catalog/products");

    await expect(
      createProduct(USER_ID, ORG_ID, {
        sku: "SVC-001",
        name: "Consulting",
        productType: ProductType.SERVICE,
        isInventoryTracked: true,
      })
    ).rejects.toMatchObject({ code: "SERVICE_CANNOT_TRACK_INVENTORY" });

    mockProductModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "dup-prod" }) }),
    });

    await expect(
      createProduct(USER_ID, ORG_ID, {
        sku: "PROD-001",
        name: "Widget",
        productType: ProductType.PRODUCT,
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("validates preferredVendorId and accounting account types within the organization", async () => {
    const { createProduct } = await import("@/modules/catalog/products");

    mockProductModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => null }),
    });
    mockVendorModel.findOne.mockReturnValue({
      select: () => ({ session: () => ({ lean: async () => null }) }),
    });

    await expect(
      createProduct(USER_ID, ORG_ID, {
        sku: "PROD-002",
        name: "Cross-Tenant Vendor Item",
        preferredVendorId: VEND_ID,
      })
    ).rejects.toBeInstanceOf(NotFoundError);

    mockVendorModel.findOne.mockReturnValue({
      select: () => ({ session: () => ({ lean: async () => ({ _id: VEND_ID }) }) }),
    });
    mockAccountModel.findOne.mockReturnValue({
      session: () => ({
        lean: async () => ({
          _id: ACC_ID,
          code: "1010",
          type: AccountType.ASSET, // Wrong type for salesRevenueAccountId!
        }),
      }),
    });

    await expect(
      createProduct(USER_ID, ORG_ID, {
        sku: "PROD-003",
        name: "Invalid Account Mapping",
        preferredVendorId: VEND_ID,
        salesRevenueAccountId: ACC_ID,
      })
    ).rejects.toMatchObject({ code: "INVALID_ACCOUNT_MAPPING" });
  });

  it("prevents circular parent-child category references", async () => {
    const { updateCategory } = await import("@/modules/catalog/categories");

    mockCategoryModel.findOne
      .mockReturnValueOnce({
        lean: async () => ({ _id: CAT_A, organizationId: ORG_ID, parentCategoryId: null }),
      })
      .mockReturnValueOnce({
        select: () => ({
          lean: async () => ({ _id: CAT_B, parentCategoryId: CAT_A }),
        }),
      });

    await expect(
      updateCategory(USER_ID, ORG_ID, CAT_A, { parentCategoryId: CAT_B })
    ).rejects.toBeInstanceOf(AppError);
  });

  it("auto-seeds default units and prevents duplicate unit codes", async () => {
    const { listUnits, createUnit } = await import("@/modules/catalog/units");

    mockUnitModel.countDocuments.mockReturnValue({
      session: async () => 0,
    });
    mockUnitModel.find.mockReturnValue({
      sort: () => ({
        lean: async () => [
          {
            _id: "u-1",
            organizationId: ORG_ID,
            unitCode: "PCS",
            name: "Piece",
            symbol: "pc",
            decimalPrecision: 0,
            isSystem: true,
            isActive: true,
          },
        ],
      }),
    });

    const units = await listUnits(USER_ID, ORG_ID);
    expect(mockUnitModel.create).toHaveBeenCalledTimes(1);
    expect(units[0].unitCode).toBe("PCS");

    mockUnitModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "u-1" }) }),
    });

    await expect(
      createUnit(USER_ID, ORG_ID, {
        unitCode: "PCS",
        name: "Piece",
        symbol: "pc",
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("soft deactivates product and enforces cross-tenant isolation", async () => {
    const { updateProduct, listProducts } = await import(
      "@/modules/catalog/products"
    );

    mockProductModel.findOne.mockReturnValue({
      lean: async () => ({
        _id: PROD_ID,
        organizationId: ORG_ID,
        productType: ProductType.PRODUCT,
        isActive: true,
      }),
    });
    mockProductModel.findOneAndUpdate.mockReturnValue({
      lean: async () => ({
        _id: PROD_ID,
        organizationId: ORG_ID,
        sku: "PROD-001",
        name: "Widget",
        description: null,
        categoryId: null,
        productType: ProductType.PRODUCT,
        unitId: null,
        unitOfMeasurement: "PCS",
        purchasePrice: toDecimal128("10.00"),
        sellingPrice: toDecimal128("15.00"),
        currency: "BDT",
        taxRate: toDecimal128("0.00"),
        isInventoryTracked: true,
        minimumStockLevel: toDecimal128("5.00"),
        preferredVendorId: null,
        inventoryAssetAccountId: null,
        salesRevenueAccountId: null,
        cogsAccountId: null,
        purchaseExpenseAccountId: null,
        salesTaxPayableAccountId: null,
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });

    const updated = await updateProduct(USER_ID, ORG_ID, PROD_ID, {
      isActive: false,
    });
    expect(updated.isActive).toBe(false);

    mockRequireOrgPermission.mockRejectedValueOnce(
      new ForbiddenError("Cross-tenant access denied", "CROSS_TENANT_ACCESS_DENIED")
    );
    await expect(listProducts(USER_ID, "other-org", {})).rejects.toBeInstanceOf(
      ForbiddenError
    );
  });

  it("creates product without generating journal entries", async () => {
    const { createProduct } = await import("@/modules/catalog/products");

    mockProductModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => null }),
    });
    mockProductModel.create.mockResolvedValue([
      {
        toObject: () => ({
          _id: PROD_ID,
          organizationId: ORG_ID,
          sku: "PROD-100",
          name: "Laser Printer",
          description: null,
          categoryId: null,
          productType: ProductType.PRODUCT,
          unitId: null,
          unitOfMeasurement: "PCS",
          purchasePrice: toDecimal128("15000.00"),
          sellingPrice: toDecimal128("18500.00"),
          currency: "BDT",
          taxRate: toDecimal128("15.00"),
          isInventoryTracked: true,
          minimumStockLevel: toDecimal128("2.00"),
          preferredVendorId: null,
          inventoryAssetAccountId: null,
          salesRevenueAccountId: null,
          cogsAccountId: null,
          purchaseExpenseAccountId: null,
          salesTaxPayableAccountId: null,
          isActive: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        }),
      },
    ]);

    const created = await createProduct(USER_ID, ORG_ID, {
      sku: "PROD-100",
      name: "Laser Printer",
      purchasePrice: "15000.00",
      sellingPrice: "18500.00",
      taxRate: "15.00",
      minimumStockLevel: "2.00",
    });

    expect(created.sku).toBe("PROD-100");
    expect(mockJournalEntryModel.create).not.toHaveBeenCalled();
    expect(mockJournalLineModel.create).not.toHaveBeenCalled();
  });

  it("prevents deleting categories and units referenced by products", async () => {
    const { deleteCategory } = await import("@/modules/catalog/categories");
    const { deleteUnit } = await import("@/modules/catalog/units");

    mockCategoryModel.findOne
      .mockReturnValueOnce({
        select: () => ({
          lean: async () => ({
            _id: CAT_A,
            categoryCode: "ELEC",
            name: "Electronics",
          }),
        }),
      })
      .mockReturnValueOnce({
        select: () => ({ lean: async () => null }),
      });
    mockProductModel.findOne.mockReturnValueOnce({
      select: () => ({ lean: async () => ({ _id: PROD_ID }) }),
    });

    await expect(
      deleteCategory(USER_ID, ORG_ID, CAT_A)
    ).rejects.toBeInstanceOf(ConflictError);

    mockUnitModel.findOne.mockReturnValueOnce({
      select: () => ({
        lean: async () => ({
          _id: "unit-custom",
          unitCode: "CTN",
          symbol: "ctn",
          isSystem: false,
        }),
      }),
    });
    mockProductModel.findOne.mockReturnValueOnce({
      select: () => ({ lean: async () => ({ _id: PROD_ID }) }),
    });

    await expect(
      deleteUnit(USER_ID, ORG_ID, "unit-custom")
    ).rejects.toBeInstanceOf(ConflictError);
  });
});
