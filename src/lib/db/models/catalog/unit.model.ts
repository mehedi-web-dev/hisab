import crypto from "crypto";
import mongoose, { Schema, type Model } from "mongoose";

export interface IUnitOfMeasurement {
  _id: string;
  organizationId: string;
  unitCode: string;
  name: string;
  symbol: string;
  decimalPrecision: number;
  isSystem: boolean;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const UnitOfMeasurementSchema = new Schema<IUnitOfMeasurement>(
  {
    _id: { type: String, default: () => crypto.randomUUID() },
    organizationId: { type: String, required: true, index: true },
    unitCode: { type: String, required: true, trim: true, uppercase: true },
    name: { type: String, required: true, trim: true },
    symbol: { type: String, required: true, trim: true },
    decimalPrecision: { type: Number, required: true, default: 2, min: 0, max: 4 },
    isSystem: { type: Boolean, default: false },
    isActive: { type: Boolean, default: true },
  },
  {
    collection: "units_of_measurement",
    timestamps: true,
  }
);

UnitOfMeasurementSchema.index(
  { organizationId: 1, unitCode: 1 },
  { unique: true }
);
UnitOfMeasurementSchema.index({ organizationId: 1, isActive: 1, name: 1 });

export const UnitOfMeasurementModel: Model<IUnitOfMeasurement> =
  mongoose.models.UnitOfMeasurement ??
  mongoose.model<IUnitOfMeasurement>(
    "UnitOfMeasurement",
    UnitOfMeasurementSchema
  );
