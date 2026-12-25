import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { CustomerModel, type ICustomer } from "@/lib/db/models/parties/customer.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  decimal128ToFixed,
  parseDecimalToMinorUnits,
  toDecimal128,
} from "@/lib/db/types";
import { ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createCustomerSchema,
  listPartiesQuerySchema,
  partyStatementQuerySchema,
  updateCustomerSchema,
} from "@/lib/validation/parties";
import { requireOrganizationPermission } from "@/modules/organizations/tenant";
import {
  buildPartyStatement,
  getPartyOutstandingBalancesMap,
  postPartyOpeningBalanceInSession,
} from "./subledger";

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function mapCustomer(doc: ICustomer, outstandingBalance: string) {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    customerCode: doc.customerCode,
    name: doc.name,
    email: doc.email,
    phone: doc.phone,
    alternatePhone: doc.alternatePhone,
    companyName: doc.companyName,
    billingAddress: doc.billingAddress,
    shippingAddress: doc.shippingAddress,
    taxId: doc.taxId,
    contactPerson: doc.contactPerson,
    openingBalance: decimal128ToFixed(doc.openingBalance),
    openingBalancePosted: doc.openingBalancePosted,
    openingBalanceEntryId: doc.openingBalanceEntryId,
    outstandingBalance,
    currency: doc.currency,
    creditLimit: decimal128ToFixed(doc.creditLimit),
    paymentTerms: doc.paymentTerms,
    notes: doc.notes,
    isActive: doc.isActive,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listCustomers(
  userId: string,
  organizationId: string,
  rawQuery: unknown
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  const query = listPartiesQuerySchema.parse(rawQuery);
  await connectToDatabase();

  const filter: Record<string, unknown> = { organizationId };
  if (query.isActive !== undefined) {
    filter.isActive = query.isActive;
  }
  if (query.search) {
    const regex = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { name: regex },
      { customerCode: regex },
      { email: regex },
      { phone: regex },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    CustomerModel.find(filter)
      .sort({ name: 1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    CustomerModel.countDocuments(filter),
  ]);

  const balanceMap = await getPartyOutstandingBalancesMap(
    organizationId,
    "CUSTOMER",
    docs.map((d) => d._id)
  );

  return {
    customers: docs.map((d) =>
      mapCustomer(d, balanceMap.get(d._id) ?? "0.00")
    ),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getCustomerById(
  userId: string,
  organizationId: string,
  customerId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const doc = await CustomerModel.findOne({
    _id: customerId,
    organizationId,
  }).lean();

  if (!doc) {
    throw new NotFoundError("Customer not found in this organization.");
  }

  const balanceMap = await getPartyOutstandingBalancesMap(
    organizationId,
    "CUSTOMER",
    [doc._id]
  );

  return mapCustomer(doc, balanceMap.get(doc._id) ?? "0.00");
}

export async function createCustomer(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createCustomerSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await CustomerModel.findOne({
    organizationId: context.organization.id,
    customerCode: input.customerCode,
  })
    .select("_id")
    .lean();

  if (existing) {
    throw new ConflictError(
      `Customer code "${input.customerCode}" already exists in this organization.`
    );
  }

  const hasOpeningBalance =
    parseDecimalToMinorUnits(input.openingBalance) > BigInt(0);
  const currency = input.currency ?? context.organization.currency;

  const created = await runInTransaction(async (session) => {
    const [customer] = await CustomerModel.create(
      [
        {
          organizationId: context.organization.id,
          customerCode: input.customerCode,
          name: input.name,
          email: input.email ?? null,
          phone: input.phone ?? null,
          alternatePhone: input.alternatePhone ?? null,
          companyName: input.companyName ?? null,
          billingAddress: input.billingAddress ?? null,
          shippingAddress: input.shippingAddress ?? null,
          taxId: input.taxId ?? null,
          contactPerson: input.contactPerson ?? null,
          openingBalance: toDecimal128(input.openingBalance),
          openingBalancePosted: false,
          openingBalanceEntryId: null,
          currency,
          creditLimit: toDecimal128(input.creditLimit),
          paymentTerms: input.paymentTerms ?? null,
          notes: input.notes ?? null,
          isActive: true,
        },
      ],
      { session }
    );

    if (hasOpeningBalance) {
      const posted = await postPartyOpeningBalanceInSession({
        session,
        organizationId: context.organization.id,
        actorUserId: userId,
        currency,
        partyType: "CUSTOMER",
        partyId: customer._id,
        partyCode: customer.customerCode,
        partyName: customer.name,
        amount: input.openingBalance,
        entryDate: input.openingBalanceDate ?? new Date(),
        idempotencyKey: input.idempotencyKey,
      });

      customer.openingBalancePosted = true;
      customer.openingBalanceEntryId = posted.entryId;
      await customer.save({ session });
    }

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "customer.created",
          entityType: "Customer",
          entityId: customer._id,
          metadata: {
            customerCode: customer.customerCode,
            name: customer.name,
          },
        },
      ],
      { session }
    );

    return customer.toObject();
  });

  const balanceMap = await getPartyOutstandingBalancesMap(
    context.organization.id,
    "CUSTOMER",
    [created._id]
  );

  return mapCustomer(created, balanceMap.get(created._id) ?? "0.00");
}

export async function updateCustomer(
  userId: string,
  organizationId: string,
  customerId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateCustomerSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await CustomerModel.findOne({
    _id: customerId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Customer not found in this organization.");
  }

  const updates: Record<string, unknown> = {};
  if (input.name !== undefined) updates.name = input.name;
  if (input.email !== undefined) updates.email = input.email;
  if (input.phone !== undefined) updates.phone = input.phone;
  if (input.alternatePhone !== undefined) updates.alternatePhone = input.alternatePhone;
  if (input.companyName !== undefined) updates.companyName = input.companyName;
  if (input.billingAddress !== undefined) updates.billingAddress = input.billingAddress;
  if (input.shippingAddress !== undefined) updates.shippingAddress = input.shippingAddress;
  if (input.taxId !== undefined) updates.taxId = input.taxId;
  if (input.contactPerson !== undefined) updates.contactPerson = input.contactPerson;
  if (input.creditLimit !== undefined) updates.creditLimit = toDecimal128(input.creditLimit);
  if (input.paymentTerms !== undefined) updates.paymentTerms = input.paymentTerms;
  if (input.notes !== undefined) updates.notes = input.notes;
  if (input.isActive !== undefined) updates.isActive = input.isActive;

  const updated = await CustomerModel.findOneAndUpdate(
    { _id: customerId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action:
      input.isActive === false
        ? "customer.deactivated"
        : "customer.updated",
    entityType: "Customer",
    entityId: customerId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  if (!updated) {
    throw new NotFoundError("Customer not found in this organization.");
  }

  const balanceMap = await getPartyOutstandingBalancesMap(
    context.organization.id,
    "CUSTOMER",
    [updated._id]
  );

  return mapCustomer(updated, balanceMap.get(updated._id) ?? "0.00");
}

export async function getCustomerStatement(
  userId: string,
  organizationId: string,
  customerId: string,
  rawQuery: unknown
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  const query = partyStatementQuerySchema.parse(rawQuery);
  await connectToDatabase();

  const customer = await CustomerModel.findOne({
    _id: customerId,
    organizationId,
  }).lean();

  if (!customer) {
    throw new NotFoundError("Customer not found in this organization.");
  }

  return buildPartyStatement({
    organizationId,
    partyType: "CUSTOMER",
    partyId: customer._id,
    partyCode: customer.customerCode,
    partyName: customer.name,
    currency: customer.currency,
    fromDate: query.fromDate,
    toDate: query.toDate,
  });
}
