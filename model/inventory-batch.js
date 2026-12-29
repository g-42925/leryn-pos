import { Schema, model, models } from "mongoose";

const InventoryBatchSchema = new Schema(
  {
    inventoryItemId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    batchNumber: {
      type: String,
      required: true,
      trim: true,
    },
    sourceCentralBatchId: {
      type: Schema.Types.ObjectId,
      ref: 'CentralStockBatch',
      default: null,
    },
    sourceBatchNumber: {
      type: String,
      default: "",
      trim: true,
    },
    sourcePurchaseId: {
      type: Schema.Types.ObjectId,
      ref: 'Purchase',
      default: null,
    },
    sourcePurchaseOrderId: {
      type: Schema.Types.ObjectId,
      ref: 'CentralPurchaseOrder',
      default: null,
    },
    sourcePoNumber: {
      type: String,
      default: "",
      trim: true,
    },
    expirationDate: {
      type: Date,
      default: null,
    },
    initialUsageQty: {
      type: Number,
      required: true,
      min: 0,
    },
    currentUsageQty: {
      type: Number,
      required: true,
      min: 0,
    },
    status: {
      type: String,
      enum: ['active', 'depleted'],
      default: 'active',
    }
  },
  {
    timestamps: true,
  }
);

InventoryBatchSchema.index({ inventoryItemId: 1, accountId: 1, status: 1, expirationDate: 1 });
InventoryBatchSchema.index({ accountId: 1, sourceCentralBatchId: 1 });

const inventoryBatch = models.InventoryBatch || model("InventoryBatch", InventoryBatchSchema);

export {
  inventoryBatch
}
