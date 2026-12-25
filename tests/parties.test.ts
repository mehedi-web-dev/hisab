import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  JournalEntryStatus,
  OrganizationRole,
  toDecimal128,
} from "@/lib/db/types";
import { ConflictError, ForbiddenError } from "@/lib/security/errors";

const {
  mockSession,
  mockRequireOrgPermission,
  mockCustomerModel,
  mockVendorModel,
  mockAccountModel,
  mockFiscalPeriodModel,
  mockJournalEntryModel,
  mockJournalLineModel,
  mockSettingsModel,
  mockAuditLogModel,
} = vi.hoisted(() => ({
  mockSession: { id: "party-tx-session" },
  mockRequireOrgPermission: vi.fn(),
  mockCustomerModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    countDocuments: vi.fn(),
    create: vi.fn(),
  },
  mockVendorModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    findOneAndUpdate: vi.fn(),
    countDocuments: vi.fn(),
    create: vi.fn(),
  },
  mockAccountModel: {
    findOne: vi.fn(),
  },
  mockFiscalPeriodModel: {
    findOne: vi.fn(),
  },
  mockJournalEntryModel: {
    find: vi.fn(),
    findOne: vi.fn(),
    create: vi.fn(),
  },
  mockJournalLineModel: {
    find: vi.fn(),
    create: vi.fn(),
  },
  mockSettingsModel: {
    findOneAndUpdate: vi.fn(),
  },
  mockAuditLogModel: {
    create: vi.fn(),
  },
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
vi.mock("@/lib/db/models/parties/customer.model", () => ({
  CustomerModel: mockCustomerModel,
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
const CUST_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const VEND_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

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

describe("Phase 3.1 & 3.2 Customer & Vendor Management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireOrgPermission.mockResolvedValue(makeContext());
  });

  it("prevents duplicate customerCode and vendorCode within an organization", async () => {
    const { createCustomer } = await import("@/modules/parties/customers");
    const { createVendor } = await import("@/modules/parties/vendors");

    mockCustomerModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "existing-c" }) }),
    });

    await expect(
      createCustomer(USER_ID, ORG_ID, {
        customerCode: "CUST-001",
        name: "Acme Buyer",
      })
    ).rejects.toBeInstanceOf(ConflictError);

    mockVendorModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => ({ _id: "existing-v" }) }),
    });

    await expect(
      createVendor(USER_ID, ORG_ID, {
        vendorCode: "VEND-001",
        name: "Acme Supplier",
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("lists customers with search, active filter, pagination, and GL-derived outstanding balances", async () => {
    const { listCustomers } = await import("@/modules/parties/customers");

    mockCustomerModel.find.mockReturnValue({
      sort: () => ({
        skip: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: CUST_ID,
                organizationId: ORG_ID,
                customerCode: "CUST-001",
                name: "Padma Retail",
                email: "padma@example.com",
                phone: "01700000000",
                openingBalance: toDecimal128("500.00"),
                openingBalancePosted: true,
                openingBalanceEntryId: "e-1",
                currency: "BDT",
                creditLimit: toDecimal128("5000.00"),
                isActive: true,
                createdAt: new Date(),
                updatedAt: new Date(),
              },
            ],
          }),
        }),
      }),
    });
    mockCustomerModel.countDocuments.mockResolvedValue(1);
    mockJournalLineModel.find.mockReturnValue({
      lean: async () => [
        {
          journalEntryId: "e-1",
          customerId: CUST_ID,
          debit: toDecimal128("500.00"),
          credit: toDecimal128("0.00"),
        },
        {
          journalEntryId: "e-2",
          customerId: CUST_ID,
          debit: toDecimal128("0.00"),
          credit: toDecimal128("150.25"),
        },
      ],
    });
    mockJournalEntryModel.find.mockReturnValue({
      select: () => ({
        lean: async () => [{ _id: "e-1" }, { _id: "e-2" }],
      }),
    });

    const result = await listCustomers(USER_ID, ORG_ID, {
      search: "Padma",
      isActive: "true",
      page: "1",
      limit: "10",
    });

    expect(result.customers).toHaveLength(1);
    expect(result.customers[0].outstandingBalance).toBe("349.75");
    expect(result.pagination.total).toBe(1);
  });

  it("posts Customer opening balance atomically into AR (1100) and Opening Balance Equity (3900)", async () => {
    const { createCustomer } = await import("@/modules/parties/customers");

    mockCustomerModel.findOne.mockReturnValue({
      select: () => ({ lean: async () => null }),
    });

    const savedDoc = {
      _id: CUST_ID,
      organizationId: ORG_ID,
      customerCode: "CUST-100",
      name: "Meghna Corp",
      openingBalance: toDecimal128("750.00"),
      openingBalancePosted: false,
      openingBalanceEntryId: null as string | null,
      currency: "BDT",
      creditLimit: toDecimal128("0.00"),
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
      save: vi.fn(async () => undefined),
      toObject() {
        return { ...this };
      },
    };
    mockCustomerModel.create.mockResolvedValue([savedDoc]);
    mockJournalEntryModel.findOne.mockReturnValue({
      session: () => ({ lean: async () => null }),
    });
    mockFiscalPeriodModel.findOne.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => ({ _id: "fp-1", name: "FY 2027", status: "OPEN" }),
        }),
      }),
    });
    mockAccountModel.findOne
      .mockReturnValueOnce({
        session: () => ({ lean: async () => ({ _id: "acc-ar", code: "1100" }) }),
      })
      .mockReturnValueOnce({
        session: () => ({ lean: async () => ({ _id: "acc-ob", code: "3900" }) }),
      });
    mockSettingsModel.findOneAndUpdate.mockReturnValue({
      lean: async () => ({ nextEntryNumber: 1, entryNumberPrefix: "JE-" }),
    });
    mockJournalEntryModel.create.mockResolvedValue([
      { _id: "je-cust-ob", entryNumber: "JE-CUST-OB-00001" },
    ]);
    mockJournalLineModel.find.mockReturnValue({
      lean: async () => [
        {
          journalEntryId: "je-cust-ob",
          customerId: CUST_ID,
          debit: toDecimal128("750.00"),
          credit: toDecimal128("0.00"),
        },
      ],
    });
    mockJournalEntryModel.find.mockReturnValue({
      select: () => ({ lean: async () => [{ _id: "je-cust-ob" }] }),
    });

    const created = await createCustomer(USER_ID, ORG_ID, {
      customerCode: "CUST-100",
      name: "Meghna Corp",
      openingBalance: "750.00",
      idempotencyKey: "cust-ob-100",
    });

    expect(created.openingBalancePosted).toBe(true);
    expect(created.openingBalanceEntryId).toBe("je-cust-ob");
    expect(created.outstandingBalance).toBe("750.00");
    expect(mockJournalLineModel.create).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          accountId: "acc-ar",
          customerId: CUST_ID,
          debit: toDecimal128("750.0000"),
        }),
      ]),
      expect.anything()
    );
  });

  it("calculates Vendor statement with opening balance, date filtering, and running balance", async () => {
    const { getVendorStatement } = await import("@/modules/parties/vendors");

    mockVendorModel.findOne.mockReturnValue({
      lean: async () => ({
        _id: VEND_ID,
        organizationId: ORG_ID,
        vendorCode: "VEND-001",
        name: "Jamuna Suppliers",
        currency: "BDT",
      }),
    });

    mockJournalLineModel.find.mockReturnValue({
      lean: async () => [
        {
          journalEntryId: "ve-1",
          vendorId: VEND_ID,
          lineNumber: 2,
          description: "Opening Payable",
          debit: toDecimal128("0.00"),
          credit: toDecimal128("400.00"),
        },
        {
          journalEntryId: "ve-2",
          vendorId: VEND_ID,
          lineNumber: 2,
          description: "Vendor Payment",
          debit: toDecimal128("150.00"),
          credit: toDecimal128("0.00"),
        },
      ],
    });

    mockJournalEntryModel.find.mockReturnValue({
      sort: () => ({
        lean: async () => [
          {
            _id: "ve-1",
            entryNumber: "JE-VEND-OB-00001",
            entryDate: new Date("2026-07-01"),
            createdAt: new Date("2026-07-01"),
            reference: "VEND-001",
            description: "Opening",
            status: JournalEntryStatus.POSTED,
          },
          {
            _id: "ve-2",
            entryNumber: "JE-00002",
            entryDate: new Date("2026-08-10"),
            createdAt: new Date("2026-08-10"),
            reference: "PAY-1",
            description: "Payment",
            status: JournalEntryStatus.POSTED,
          },
        ],
      }),
    });

    const stmt = await getVendorStatement(USER_ID, ORG_ID, VEND_ID, {
      fromDate: "2026-08-01",
      toDate: "2026-08-31",
    });

    expect(stmt.openingBalance).toBe("400.00");
    expect(stmt.transactions).toHaveLength(1);
    expect(stmt.transactions[0].runningBalance).toBe("250.00");
    expect(stmt.closingBalance).toBe("250.00");
  });

  it("soft deactivates customer and enforces cross-tenant & RBAC restrictions", async () => {
    const { updateCustomer, listCustomers } = await import(
      "@/modules/parties/customers"
    );

    mockCustomerModel.findOne.mockReturnValue({
      lean: async () => ({ _id: CUST_ID, organizationId: ORG_ID, isActive: true }),
    });
    mockCustomerModel.findOneAndUpdate.mockReturnValue({
      lean: async () => ({
        _id: CUST_ID,
        organizationId: ORG_ID,
        customerCode: "CUST-001",
        name: "Padma Retail",
        openingBalance: toDecimal128("0.00"),
        openingBalancePosted: false,
        openingBalanceEntryId: null,
        currency: "BDT",
        creditLimit: toDecimal128("0.00"),
        isActive: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      }),
    });
    mockJournalLineModel.find.mockReturnValue({ lean: async () => [] });

    const deactivated = await updateCustomer(USER_ID, ORG_ID, CUST_ID, {
      isActive: false,
    });
    expect(deactivated.isActive).toBe(false);

    mockRequireOrgPermission.mockRejectedValueOnce(
      new ForbiddenError("Cross-tenant access denied", "CROSS_TENANT_ACCESS_DENIED")
    );
    await expect(
      listCustomers(USER_ID, "other-org", {})
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
