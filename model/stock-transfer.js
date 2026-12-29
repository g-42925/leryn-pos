import { Schema, model, models } from "mongoose";

const StockTransferBatchAllocationSchema = new Schema(
  {
    centralStockBatchId: { type: Schema.Types.ObjectId, ref: "CentralStockBatch", required: true },
    batchNumber: { type: String, required: true },
    usageQuantity: { type: Number, required: true, min: 0 },
    stockQuantity: { type: Number, required: true, min: 0 },
    expirationDate: { type: Date, default: null },
    purchaseId: { type: Schema.Types.ObjectId, ref: "Purchase", default: null },
    purchaseOrderId: { type: Schema.Types.ObjectId, ref: "CentralPurchaseOrder", default: null },
    poNumber: { type: String, default: "" },
    receivedAt: { type: Date, default: null },
  },
  { _id: false }
);

const StockTransferSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", required: true },
    purchaseItemId: { type: Schema.Types.ObjectId, ref: "PurchaseItem", required: true },
    itemName: { type: String, required: true, trim: true },
    stockUnit: { type: String, required: true, trim: true },
    usageUnit: { type: String, required: true, trim: true },
    conversionValue: { type: Number, required: true, min: 1 },
    isContinuousWeight: { type: Boolean, default: false },
    hasExpiry: { type: Boolean, default: false },
    costPerUsageUnit: { type: Number, default: 0, min: 0 },
    sentQuantity: { type: Number, required: true, min: 0 },
    batchAllocations: { type: [StockTransferBatchAllocationSchema], default: [] },
    batchReceiptAllocations: { type: [StockTransferBatchAllocationSchema], default: [] },
    receivedQuantity: { type: Number, default: null, min: 0 },
    status: { type: String, enum: ["sent", "received"], default: "sent" },
    expirationDate: { type: Date, default: null },
    notes: { type: String, default: "", trim: true },
    receiptNotes: { type: String, default: "", trim: true },
    sentBy: { type: String, default: "" },
    sentAt: { type: Date, default: Date.now },
    receivedBy: { type: String, default: "" },
    receivedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

StockTransferSchema.index({ accountId: 1, branchId: 1, status: 1, sentAt: -1 });
StockTransferSchema.index({ accountId: 1, "batchAllocations.centralStockBatchId": 1 });

export default models.StockTransfer || model("StockTransfer", StockTransferSchema);
