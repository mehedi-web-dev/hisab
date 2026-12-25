import { connectToDatabase, runInTransaction } from "@/lib/db/mongodb";
import { VendorModel, type IVendor } from "@/lib/db/models/parties/vendor.model";
import { AuditLogModel } from "@/lib/db/models/audit-log.model";
import {
  decimal128ToFixed,
  parseDecimalToMinorUnits,
  toDecimal128,
} from "@/lib/db/types";
import { ConflictError, NotFoundError } from "@/lib/security/errors";
import {
  createVendorSchema,
  listPartiesQuerySchema,
  partyStatementQuerySchema,
  updateVendorSchema,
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

function mapVendor(doc: IVendor, outstandingBalance: string) {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    vendorCode: doc.vendorCode,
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

export async function listVendors(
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
      { vendorCode: regex },
      { email: regex },
      { phone: regex },
    ];
  }

  const skip = (query.page - 1) * query.limit;
  const [docs, total] = await Promise.all([
    VendorModel.find(filter)
      .sort({ name: 1, createdAt: -1 })
      .skip(skip)
      .limit(query.limit)
      .lean(),
    VendorModel.countDocuments(filter),
  ]);

  const balanceMap = await getPartyOutstandingBalancesMap(
    organizationId,
    "VENDOR",
    docs.map((d) => d._id)
  );

  return {
    vendors: docs.map((d) => mapVendor(d, balanceMap.get(d._id) ?? "0.00")),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    },
  };
}

export async function getVendorById(
  userId: string,
  organizationId: string,
  vendorId: string
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  await connectToDatabase();

  const doc = await VendorModel.findOne({
    _id: vendorId,
    organizationId,
  }).lean();

  if (!doc) {
    throw new NotFoundError("Vendor not found in this organization.");
  }

  const balanceMap = await getPartyOutstandingBalancesMap(
    organizationId,
    "VENDOR",
    [doc._id]
  );

  return mapVendor(doc, balanceMap.get(doc._id) ?? "0.00");
}

export async function createVendor(
  userId: string,
  organizationId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = createVendorSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await VendorModel.findOne({
    organizationId: context.organization.id,
    vendorCode: input.vendorCode,
  })
    .select("_id")
    .lean();

  if (existing) {
    throw new ConflictError(
      `Vendor code "${input.vendorCode}" already exists in this organization.`
    );
  }

  const hasOpeningBalance =
    parseDecimalToMinorUnits(input.openingBalance) > BigInt(0);
  const currency = input.currency ?? context.organization.currency;

  const created = await runInTransaction(async (session) => {
    const [vendor] = await VendorModel.create(
      [
        {
          organizationId: context.organization.id,
          vendorCode: input.vendorCode,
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
        partyType: "VENDOR",
        partyId: vendor._id,
        partyCode: vendor.vendorCode,
        partyName: vendor.name,
        amount: input.openingBalance,
        entryDate: input.openingBalanceDate ?? new Date(),
        idempotencyKey: input.idempotencyKey,
      });

      vendor.openingBalancePosted = true;
      vendor.openingBalanceEntryId = posted.entryId;
      await vendor.save({ session });
    }

    await AuditLogModel.create(
      [
        {
          organizationId: context.organization.id,
          actorUserId: userId,
          action: "vendor.created",
          entityType: "Vendor",
          entityId: vendor._id,
          metadata: {
            vendorCode: vendor.vendorCode,
            name: vendor.name,
          },
        },
      ],
      { session }
    );

    return vendor.toObject();
  });

  const balanceMap = await getPartyOutstandingBalancesMap(
    context.organization.id,
    "VENDOR",
    [created._id]
  );

  return mapVendor(created, balanceMap.get(created._id) ?? "0.00");
}

export async function updateVendor(
  userId: string,
  organizationId: string,
  vendorId: string,
  rawInput: unknown
) {
  const context = await requireOrganizationPermission(
    userId,
    "accounting:write",
    organizationId
  );
  const input = updateVendorSchema.parse(rawInput);

  await connectToDatabase();

  const existing = await VendorModel.findOne({
    _id: vendorId,
    organizationId: context.organization.id,
  }).lean();

  if (!existing) {
    throw new NotFoundError("Vendor not found in this organization.");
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

  const updated = await VendorModel.findOneAndUpdate(
    { _id: vendorId, organizationId: context.organization.id },
    { $set: updates },
    { returnDocument: "after" }
  ).lean();

  await AuditLogModel.create({
    organizationId: context.organization.id,
    actorUserId: userId,
    action: input.isActive === false ? "vendor.deactivated" : "vendor.updated",
    entityType: "Vendor",
    entityId: vendorId,
    metadata: { updatedFields: Object.keys(updates) },
  });

  if (!updated) {
    throw new NotFoundError("Vendor not found in this organization.");
  }

  const balanceMap = await getPartyOutstandingBalancesMap(
    context.organization.id,
    "VENDOR",
    [updated._id]
  );

  return mapVendor(updated, balanceMap.get(updated._id) ?? "0.00");
}

export async function getVendorStatement(
  userId: string,
  organizationId: string,
  vendorId: string,
  rawQuery: unknown
) {
  await requireOrganizationPermission(userId, "accounting:read", organizationId);
  const query = partyStatementQuerySchema.parse(rawQuery);
  await connectToDatabase();

  const vendor = await VendorModel.findOne({
    _id: vendorId,
    organizationId,
  }).lean();

  if (!vendor) {
    throw new NotFoundError("Vendor not found in this organization.");
  }

  return buildPartyStatement({
    organizationId,
    partyType: "VENDOR",
    partyId: vendor._id,
    partyCode: vendor.vendorCode,
    partyName: vendor.name,
    currency: vendor.currency,
    fromDate: query.fromDate,
    toDate: query.toDate,
  });
}
