import { Schema, model, models } from "mongoose";

const PurchaseSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    purchaseItemId: {
      type: Schema.Types.ObjectId,
      ref: "PurchaseItem",
      required: true,
    },
    itemName: { type: String, required: true, trim: true },
    purchaseDate: { type: Date, default: Date.now },
    supplier: { type: String, default: "", trim: true },
    invoiceNumber: { type: String, default: "", trim: true },
    // Kuantitas dalam satuan stok (stockUnit).
    quantity: { type: Number, required: true, min: 0.0001 },
    stockUnit: { type: String, default: "" },
    usageQty: { type: Number, required: true, min: 0.0001 },
    // Harga per satuan stok.
    unitPrice: { type: Number, required: true, min: 0 },
    costPerUsageUnit: { type: Number, required: true, min: 0 },
    totalCost: { type: Number, required: true, min: 0 },
    expirationDate: { type: Date, default: null },
    notes: { type: String, default: "" },
    previousAverageCost: { type: Number, default: 0, min: 0 },
    newAverageCost: { type: Number, default: 0, min: 0 },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true }
);

PurchaseSchema.index({ accountId: 1, purchaseItemId: 1, purchaseDate: -1 });
PurchaseSchema.index({ accountId: 1, createdAt: -1 });

export default models.Purchase || model("Purchase", PurchaseSchema);
