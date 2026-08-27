import { Schema, model, models } from "mongoose";

const InventoryTransactionSchema = new Schema(
  {
    inventoryItemId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryItem',
      required: true,
    },
    inventoryBatchId: {
      type: Schema.Types.ObjectId,
      ref: 'InventoryBatch',
      default: null,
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
    type: {
      type: String,
      enum: ['in', 'out'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    source: {
      type: String,
      trim: true,
      default: null, // Only required for 'in', but making it optional in DB layer to support 'out' without source
    },
    date: {
      type: Date,
      default: Date.now,
    },
    isEditable: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

InventoryTransactionSchema.index({ inventoryItemId: 1, accountId: 1, type: 1, date: -1 });
InventoryTransactionSchema.index({ accountId: 1, type: 1, date: -1 });

const inventoryTransaction = models.InventoryTransaction || model("InventoryTransaction", InventoryTransactionSchema);

export {
  inventoryTransaction
};
