import { Schema, model, models } from "mongoose";

const StockUnitSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    stockUnit: { type: String, required: true, trim: true, uppercase: true },
    usageUnit: { type: String, required: true, trim: true, uppercase: true },
    conversionValue: { type: Number, required: true, min: 1 },
    isContinuousWeight: { type: Boolean, default: false },
  },
  { timestamps: true }
);

StockUnitSchema.index({ accountId: 1, stockUnit: 1, usageUnit: 1 }, { unique: true });

export default models.StockUnit || model("StockUnit", StockUnitSchema);
