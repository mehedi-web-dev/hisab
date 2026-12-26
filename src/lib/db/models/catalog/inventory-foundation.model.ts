import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";
import {
  InventoryValuationMethod,
  StockMovementType,
} from "@/lib/db/types";

export interface IInventoryLocation {
  _id: string;
  organizationId: string;
  locationCode: string;
  name: string;
  isDefault: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const InventoryLocationSchema = new Schema<IInventoryLocation>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    locationCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    isDefault: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "inventory_locations",
    timestamps: true,
  }
);

InventoryLocationSchema.index(
  { organizationId: 1, locationCode: 1 },
  { unique: true }
);

export const InventoryLocationModel: Model<IInventoryLocation> =
  mongoose.models.InventoryLocation ??
  mongoose.model<IInventoryLocation>(
    "InventoryLocation",
    InventoryLocationSchema
  );

export interface IStockMovement {
  _id: string;
  organizationId: string;
  productId: string;
  locationId: string;
  movementType: StockMovementType;
  quantity: mongoose.Types.Decimal128;
  unitCost: mongoose.Types.Decimal128;
  totalCost: mongoose.Types.Decimal128;
  valuationMethod: InventoryValuationMethod;
  journalEntryId: string | null;
  referenceType: string | null;
  referenceId: string | null;
  movementDate: Date;
  notes: string | null;
  createdByUserId: string;
  createdAt: Date;
  updatedAt: Date;
}

const StockMovementSchema = new Schema<IStockMovement>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    productId: { type: String, required: true },
    locationId: { type: String, required: true },
    movementType: {
      type: String,
      enum: Object.values(StockMovementType),
      required: true,
    },
    quantity: { type: Schema.Types.Decimal128, required: true },
    unitCost: { type: Schema.Types.Decimal128, required: true },
    totalCost: { type: Schema.Types.Decimal128, required: true },
    valuationMethod: {
      type: String,
      enum: Object.values(InventoryValuationMethod),
      default: InventoryValuationMethod.WEIGHTED_AVERAGE,
    },
    journalEntryId: { type: String, default: null },
    referenceType: { type: String, default: null },
    referenceId: { type: String, default: null },
    movementDate: { type: Date, required: true },
    notes: { type: String, default: null },
    createdByUserId: { type: String, required: true },
  },
  {
    collection: "stock_movements",
    timestamps: true,
  }
);

StockMovementSchema.index({ organizationId: 1, productId: 1, movementDate: 1 });
StockMovementSchema.index({ organizationId: 1, locationId: 1, productId: 1 });
StockMovementSchema.index({ organizationId: 1, journalEntryId: 1 });

export const StockMovementModel: Model<IStockMovement> =
  mongoose.models.StockMovement ??
  mongoose.model<IStockMovement>("StockMovement", StockMovementSchema);
