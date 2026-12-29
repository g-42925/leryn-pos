import { Schema, model, models } from "mongoose";

const PurchaseSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    poNumber: { type: String, default: "", trim: true },
    purchaseOrderId: {
      type: Schema.Types.ObjectId,
      ref: "CentralPurchaseOrder",
      default: null,
    },
    purchaseItemId: {
      type: Schema.Types.ObjectId,
      ref: "PurchaseItem",
      required: true,
    },
    itemName: { type: String, required: true, trim: true },
    purchaseDate: { type: Date, default: Date.now },
    supplier: { type: String, default: "", trim: true },
    hasExpiry: { type: Boolean, default: true },
    // Kuantitas dalam satuan stok (stockUnit).
    quantity: { type: Number, required: true, min: 0.0001 },
    receivedQuantity: { type: Number, default: 0, min: 0 },
    stockUnit: { type: String, default: "" },
    usageQty: { type: Number, required: true, default: 0, min: 0 },
    // Harga per satuan stok.
    unitPrice: { type: Number, required: true, min: 0 },
    costPerUsageUnit: { type: Number, required: true, min: 0 },
    totalCost: { type: Number, required: true, min: 0 },
    expirationDate: { type: Date, default: null },
    notes: { type: String, default: "" },
    previousAverageCost: { type: Number, default: 0, min: 0 },
    newAverageCost: { type: Number, default: 0, min: 0 },
    receivedAt: { type: Date, default: null },
    receipts: {
      type: [
        {
          quantity: { type: Number, required: true, min: 0.0001 },
          usageQty: { type: Number, required: true, min: 0.0001 },
          unitPrice: { type: Number, required: true, min: 0 },
          totalCost: { type: Number, required: true, min: 0 },
          expirationDate: { type: Date, default: null },
          receivedAt: { type: Date, default: Date.now },
          previousAverageCost: { type: Number, default: 0, min: 0 },
          newAverageCost: { type: Number, default: 0, min: 0 },
          receivedBy: { type: String, default: "" },
          notes: { type: String, default: "" },
          centralStockBatchId: { type: Schema.Types.ObjectId, ref: "CentralStockBatch", default: null },
          batchNumber: { type: String, default: "" },
        },
      ],
      default: [],
    },
    createdBy: { type: String, default: "" },
  },
  { timestamps: true }
);

PurchaseSchema.index({ accountId: 1, purchaseItemId: 1, purchaseDate: -1 });
PurchaseSchema.index({ accountId: 1, createdAt: -1 });
PurchaseSchema.index({ accountId: 1, poNumber: 1 }, { unique: true, sparse: true });

export default models.Purchase || model("Purchase", PurchaseSchema);
