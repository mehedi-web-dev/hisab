import { describe, expect, it, vi, beforeEach } from "vitest";
import {
  AccountType,
  FiscalPeriodStatus,
  JournalEntryStatus,
  OrganizationRole,
  toDecimal128,
} from "@/lib/db/types";
import {
  AppError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/security/errors";

const mockSession = { id: "mongo-tx-session" };

const mockRequireOrgPermission = vi.fn();
const mockAccountModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  countDocuments: vi.fn(),
  create: vi.fn(),
};
const mockFiscalPeriodModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  findOneAndUpdate: vi.fn(),
  create: vi.fn(),
};
const mockJournalEntryModel = {
  find: vi.fn(),
  findOne: vi.fn(),
  create: vi.fn(),
  deleteOne: vi.fn(),
};
const mockJournalLineModel = {
  find: vi.fn(),
  create: vi.fn(),
  deleteMany: vi.fn(),
};
const mockSettingsModel = {
  findOneAndUpdate: vi.fn(),
  findOne: vi.fn(),
};
const mockOrgModel = {
  findById: vi.fn(),
};
const mockAuditLogModel = {
  create: vi.fn(),
};

vi.mock("@/lib/db/mongodb", () => ({
  connectToDatabase: vi.fn(async () => ({})),
  runInTransaction: vi.fn(
    async (fn: (session: typeof mockSession) => Promise<unknown>) => fn(mockSession)
  ),
}));

vi.mock("@/modules/organizations/tenant", () => ({
  requireOrganizationPermission: mockRequireOrgPermission,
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
vi.mock("@/lib/db/models/organization.model", () => ({
  OrganizationModel: mockOrgModel,
}));
vi.mock("@/lib/db/models/audit-log.model", () => ({
  AuditLogModel: mockAuditLogModel,
}));

const ORG_ID = "11111111-1111-4111-8111-111111111111";
const OTHER_ORG_ID = "22222222-2222-4222-8222-222222222222";
const USER_ID = "33333333-3333-4333-8333-333333333333";
const CASH_ID = "44444444-4444-4444-8444-444444444444";
const REV_ID = "55555555-5555-4555-8555-555555555555";
const EQ_ID = "66666666-6666-4666-8666-666666666666";
const PERIOD_ID = "77777777-7777-4777-8777-777777777777";
const ENTRY_ID = "88888888-8888-4888-8888-888888888888";

function makeTenantContext(orgId = ORG_ID, role = OrganizationRole.OWNER) {
  return {
    userId: USER_ID,
    role,
    organization: {
      id: orgId,
      name: "Test Org",
      slug: "test-org",
      currency: "BDT",
      fiscalYearStartMonth: 7,
      timezone: "Asia/Dhaka",
      locale: "en",
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    membership: {
      id: "mem-1",
      userId: USER_ID,
      organizationId: orgId,
      role,
      isActive: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  };
}

describe("Phase 2 Accounting Engine", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequireOrgPermission.mockResolvedValue(makeTenantContext());
  });

  it("creates accounts with unique code enforcement and prevents cross-tenant parent references", async () => {
    const { createAccount } = await import(
      "@/modules/accounting/chart-of-accounts"
    );

    mockAccountModel.findOne
      .mockReturnValueOnce({
        select: () => ({ lean: async () => null }),
      })
      .mockReturnValueOnce({
        select: () => ({ lean: async () => null }), // parent not in org
      });

    await expect(
      createAccount(USER_ID, ORG_ID, {
        code: "1050",
        name: "Petty Cash",
        type: AccountType.ASSET,
        category: "CURRENT_ASSET",
        parentAccountId: CASH_ID,
      })
    ).rejects.toBeInstanceOf(NotFoundError);

    mockAccountModel.findOne.mockReturnValueOnce({
      select: () => ({ lean: async () => ({ _id: "dup" }) }),
    });

    await expect(
      createAccount(USER_ID, ORG_ID, {
        code: "1010",
        name: "Duplicate Cash",
        type: AccountType.ASSET,
        category: "CURRENT_ASSET",
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects unbalanced opening balances and prevents duplicate opening balances per fiscal period", async () => {
    const { postOpeningBalances } = await import(
      "@/modules/accounting/opening-balances"
    );

    await expect(
      postOpeningBalances(USER_ID, ORG_ID, {
        fiscalYear: 2026,
        entryDate: "2026-07-01",
        lines: [
          { accountId: CASH_ID, debit: "500.00", credit: "0.00" },
          { accountId: EQ_ID, debit: "0.00", credit: "400.00" },
        ],
      })
    ).rejects.toBeInstanceOf(AppError);

    mockFiscalPeriodModel.findOne.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => ({
            _id: PERIOD_ID,
            name: "FY 2027",
            status: FiscalPeriodStatus.OPEN,
          }),
        }),
      }),
    });
    mockJournalEntryModel.findOne.mockReturnValue({
      select: () => ({
        session: () => ({ lean: async () => ({ _id: "existing-ob" }) }),
      }),
    });

    await expect(
      postOpeningBalances(USER_ID, ORG_ID, {
        fiscalYear: 2027,
        entryDate: "2026-07-01",
        lines: [
          { accountId: CASH_ID, debit: "500.00", credit: "0.00" },
          { accountId: EQ_ID, debit: "0.00", credit: "500.00" },
        ],
      })
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects debit-credit mismatch when creating a draft journal entry", async () => {
    const { createDraftJournalEntry } = await import(
      "@/modules/accounting/journal-entries"
    );

    await expect(
      createDraftJournalEntry(USER_ID, ORG_ID, {
        entryDate: "2026-08-01",
        description: "Unbalanced entry",
        lines: [
          { accountId: CASH_ID, debit: "100.00", credit: "0.00" },
          { accountId: REV_ID, debit: "0.00", credit: "99.00" },
        ],
      })
    ).rejects.toBeInstanceOf(AppError);
  });

  it("rejects posting into a CLOSED fiscal period", async () => {
    const { postJournalEntry } = await import(
      "@/modules/accounting/journal-entries"
    );

    mockJournalEntryModel.findOne.mockReturnValue({
      session: async () => ({
        _id: ENTRY_ID,
        organizationId: ORG_ID,
        entryNumber: "JE-00001",
        entryDate: new Date("2026-08-01"),
        status: JournalEntryStatus.DRAFT,
      }),
    });
    mockFiscalPeriodModel.findOne.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => ({
            _id: PERIOD_ID,
            name: "Aug 2026",
            status: FiscalPeriodStatus.CLOSED,
          }),
        }),
      }),
    });

    await expect(
      postJournalEntry(USER_ID, ORG_ID, ENTRY_ID)
    ).rejects.toMatchObject({
      code: "FISCAL_PERIOD_CLOSED",
    });
  });

  it("posts a balanced draft entry atomically and prevents duplicate posting", async () => {
    const { postJournalEntry } = await import(
      "@/modules/accounting/journal-entries"
    );

    const draftDoc = {
      _id: ENTRY_ID,
      organizationId: ORG_ID,
      entryNumber: "JE-00001",
      entryDate: new Date("2026-08-01"),
      status: JournalEntryStatus.DRAFT,
      totalDebit: toDecimal128("250.00"),
      totalCredit: toDecimal128("250.00"),
      postedAt: null as Date | null,
      postedByUserId: null as string | null,
      save: vi.fn(async () => undefined),
    };

    mockJournalEntryModel.findOne.mockReturnValue({
      session: async () => draftDoc,
    });
    mockFiscalPeriodModel.findOne.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => ({
            _id: PERIOD_ID,
            name: "FY 2027",
            status: FiscalPeriodStatus.OPEN,
          }),
        }),
      }),
    });
    mockJournalLineModel.find.mockReturnValue({
      session: () => ({
        lean: async () => [
          { accountId: CASH_ID, debit: toDecimal128("250.00"), credit: toDecimal128("0.00") },
          { accountId: REV_ID, debit: toDecimal128("0.00"), credit: toDecimal128("250.00") },
        ],
      }),
    });
    mockAccountModel.countDocuments.mockReturnValue({
      session: async () => 2,
    });

    const posted = await postJournalEntry(USER_ID, ORG_ID, ENTRY_ID);
    expect(posted.status).toBe(JournalEntryStatus.POSTED);
    expect(draftDoc.save).toHaveBeenCalledTimes(1);

    // Duplicate post attempt must fail
    await expect(
      postJournalEntry(USER_ID, ORG_ID, ENTRY_ID)
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("enforces posted entry immutability on update and delete", async () => {
    const { updateDraftJournalEntry, deleteDraftJournalEntry } = await import(
      "@/modules/accounting/journal-entries"
    );

    mockJournalEntryModel.findOne.mockReturnValue({
      session: async () => ({
        _id: ENTRY_ID,
        organizationId: ORG_ID,
        status: JournalEntryStatus.POSTED,
      }),
    });

    await expect(
      updateDraftJournalEntry(USER_ID, ORG_ID, ENTRY_ID, {
        description: "Tamper attempt",
      })
    ).rejects.toMatchObject({ code: "JOURNAL_ENTRY_IMMUTABLE" });

    await expect(
      deleteDraftJournalEntry(USER_ID, ORG_ID, ENTRY_ID)
    ).rejects.toMatchObject({ code: "JOURNAL_ENTRY_IMMUTABLE" });
  });

  it("creates a mirror reversal entry for a posted entry", async () => {
    const { reverseJournalEntry } = await import(
      "@/modules/accounting/journal-entries"
    );

    const postedDoc = {
      _id: ENTRY_ID,
      organizationId: ORG_ID,
      entryNumber: "JE-00001",
      description: "Cash sale",
      status: JournalEntryStatus.POSTED,
      totalDebit: toDecimal128("300.00"),
      totalCredit: toDecimal128("300.00"),
      reversedByEntryId: null as string | null,
      save: vi.fn(async () => undefined),
    };

    mockJournalEntryModel.findOne.mockReturnValue({
      session: async () => postedDoc,
    });
    mockFiscalPeriodModel.findOne.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => ({
            _id: PERIOD_ID,
            name: "FY 2027",
            status: FiscalPeriodStatus.OPEN,
          }),
        }),
      }),
    });
    mockJournalLineModel.find.mockReturnValue({
      sort: () => ({
        session: () => ({
          lean: async () => [
            { accountId: CASH_ID, debit: toDecimal128("300.00"), credit: toDecimal128("0.00"), currency: "BDT", description: "Cash" },
            { accountId: REV_ID, debit: toDecimal128("0.00"), credit: toDecimal128("300.00"), currency: "BDT", description: "Sales" },
          ],
        }),
      }),
    });
    mockSettingsModel.findOneAndUpdate.mockReturnValue({
      lean: async () => ({ nextEntryNumber: 2, entryNumberPrefix: "JE-" }),
    });
    mockJournalEntryModel.create.mockResolvedValue([
      { _id: "rev-entry-1", entryNumber: "JE-REV-00002" },
    ]);

    const res = await reverseJournalEntry(USER_ID, ORG_ID, ENTRY_ID, {
      reason: "Customer refund",
    });

    expect(res.originalStatus).toBe(JournalEntryStatus.REVERSED);
    expect(res.reversalEntryNumber).toBe("JE-REV-00002");
    expect(mockJournalLineModel.create).toHaveBeenCalledWith(
      expect.arrayContaining([
        expect.objectContaining({
          accountId: CASH_ID,
          debit: toDecimal128("0.00"),
          credit: toDecimal128("300.00"),
        }),
        expect.objectContaining({
          accountId: REV_ID,
          debit: toDecimal128("300.00"),
          credit: toDecimal128("0.00"),
        }),
      ]),
      expect.anything()
    );
  });

  it("computes General Ledger opening/running balances and balanced Trial Balance", async () => {
    const { getGeneralLedger, getTrialBalance } = await import(
      "@/modules/accounting/reports"
    );

    const accounts = [
      { _id: CASH_ID, code: "1010", name: "Cash", type: AccountType.ASSET },
      { _id: REV_ID, code: "4010", name: "Sales", type: AccountType.REVENUE },
    ];
    const entries = [
      {
        _id: "e1",
        entryNumber: "JE-00001",
        entryDate: new Date("2026-07-10"),
        createdAt: new Date("2026-07-10"),
        reference: "INV-1",
        description: "Prior sale",
      },
      {
        _id: "e2",
        entryNumber: "JE-00002",
        entryDate: new Date("2026-08-05"),
        createdAt: new Date("2026-08-05"),
        reference: "INV-2",
        description: "Current sale",
      },
    ];
    const lines = [
      { journalEntryId: "e1", accountId: CASH_ID, lineNumber: 1, debit: toDecimal128("100.00"), credit: toDecimal128("0.00") },
      { journalEntryId: "e1", accountId: REV_ID, lineNumber: 2, debit: toDecimal128("0.00"), credit: toDecimal128("100.00") },
      { journalEntryId: "e2", accountId: CASH_ID, lineNumber: 1, debit: toDecimal128("50.25"), credit: toDecimal128("0.00") },
      { journalEntryId: "e2", accountId: REV_ID, lineNumber: 2, debit: toDecimal128("0.00"), credit: toDecimal128("50.25") },
    ];

    mockAccountModel.find.mockReturnValue({
      sort: () => ({ lean: async () => accounts }),
    });
    mockJournalEntryModel.find.mockReturnValue({
      sort: () => ({ lean: async () => entries }),
      select: () => ({ lean: async () => entries }),
    });
    mockJournalLineModel.find.mockReturnValue({
      sort: () => ({ lean: async () => lines }),
      lean: async () => lines,
    });

    const gl = await getGeneralLedger(USER_ID, ORG_ID, {
      fromDate: new Date("2026-08-01"),
      toDate: new Date("2026-08-31"),
    });

    const cashGl = gl.find((g) => g.accountId === CASH_ID)!;
    expect(cashGl.openingBalance).toBe("100.00");
    expect(cashGl.closingBalance).toBe("150.25");
    expect(cashGl.transactions).toHaveLength(1);
    expect(cashGl.transactions[0].runningBalance).toBe("150.25");

    const tb = await getTrialBalance(USER_ID, ORG_ID, new Date("2026-08-31"));
    expect(tb.totalDebit).toBe("150.25");
    expect(tb.totalCredit).toBe("150.25");
    expect(tb.difference).toBe("0.00");
    expect(tb.isBalanced).toBe(true);
  });

  it("enforces cross-tenant access prevention on accounting endpoints", async () => {
    const { listAccounts } = await import(
      "@/modules/accounting/chart-of-accounts"
    );

    mockRequireOrgPermission.mockRejectedValueOnce(
      new ForbiddenError("Cross-tenant access denied", "CROSS_TENANT_ACCESS_DENIED")
    );

    await expect(
      listAccounts(USER_ID, OTHER_ORG_ID)
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
