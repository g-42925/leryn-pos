import { Schema, model, models } from "mongoose";

const CentralStockBatchSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    purchaseItemId: { type: Schema.Types.ObjectId, ref: "PurchaseItem", required: true },
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", default: null },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: "CentralPurchaseOrder", default: null },
    receiptId: { type: Schema.Types.ObjectId, default: null },
    poNumber: { type: String, default: "" },
    supplier: { type: String, default: "" },
    itemName: { type: String, required: true, trim: true },
    stockUnit: { type: String, required: true, trim: true },
    usageUnit: { type: String, required: true, trim: true },
    conversionValue: { type: Number, required: true, min: 1 },
    originType: { type: String, enum: ["purchase_receipt", "legacy"], default: "purchase_receipt" },
    batchNumber: { type: String, required: true, trim: true },
    receivedStockQty: { type: Number, required: true, min: 0 },
    receivedUsageQty: { type: Number, required: true, min: 0 },
    currentUsageQty: { type: Number, required: true, min: 0 },
    costPerUsageUnit: { type: Number, default: 0, min: 0 },
    expirationDate: { type: Date, default: null },
    receivedAt: { type: Date, default: Date.now },
    receivedBy: { type: String, default: "" },
    status: { type: String, enum: ["active", "depleted"], default: "active" },
  },
  { timestamps: true }
);

CentralStockBatchSchema.index({ accountId: 1, purchaseItemId: 1, status: 1, expirationDate: 1, receivedAt: 1 });
CentralStockBatchSchema.index({ accountId: 1, batchNumber: 1 }, { unique: true });
CentralStockBatchSchema.index(
  { accountId: 1, purchaseItemId: 1, originType: 1 },
  { unique: true, partialFilterExpression: { originType: "legacy" } }
);

export default models.CentralStockBatch || model("CentralStockBatch", CentralStockBatchSchema);
