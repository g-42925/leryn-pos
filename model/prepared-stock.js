import { Schema, model, models } from "mongoose";

const PreparedStockSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true, index: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true, index: true },
    preparedIngredientId: { type: Schema.Types.ObjectId, ref: "PreparedIngredient", required: true },
    name: { type: String, required: true, trim: true },
    stockUnit: { type: String, required: true, trim: true, uppercase: true },
    usageUnit: { type: String, required: true, trim: true, uppercase: true },
    conversionValue: { type: Number, required: true, min: 0.000001 },
    usageQty: { type: Number, default: 0, min: 0 },
    stockQty: { type: Number, default: 0, min: 0 },
    costPerUsageUnit: { type: Number, default: 0, min: 0 },
    availableAsAdditional: { type: Boolean, default: false },
  },
  { timestamps: true }
);

PreparedStockSchema.index({ accountId: 1, branchId: 1, preparedIngredientId: 1 }, { unique: true });

export default models.PreparedStock || model("PreparedStock", PreparedStockSchema);
