import { Schema, model, models } from "mongoose";

const PurchaseItemSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    name: { type: String, required: true, trim: true },
    stockUnitId: { type: Schema.Types.ObjectId, ref: "StockUnit", default: null },
    stockUnit: { type: String, required: true, trim: true },
    usageUnit: { type: String, required: true, trim: true },
    conversionValue: { type: Number, required: true, min: 1 },
    isContinuousWeight: { type: Boolean, default: false },
    hasExpiry: { type: Boolean, default: true },
    // Harga pokok rata-rata (weighted average) per satuan pakai.
    averageCostPerUsageUnit: { type: Number, default: 0, min: 0 },
    // Stok pusat dalam satuan pakai; centralStockQty selalu = centralUsageQty / conversionValue.
    centralUsageQty: { type: Number, default: 0, min: 0 },
    centralStockQty: { type: Number, default: 0, min: 0 },
    lastPurchaseAt: { type: Date, default: null },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

PurchaseItemSchema.index({ accountId: 1, name: 1 }, { unique: true });

export default models.PurchaseItem || model("PurchaseItem", PurchaseItemSchema);
