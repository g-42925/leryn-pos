import { Schema, model, models } from "mongoose";

const CentralWasteBatchAllocationSchema = new Schema(
  {
    centralStockBatchId: { type: Schema.Types.ObjectId, ref: "CentralStockBatch", required: true },
    batchNumber: { type: String, required: true },
    usageQuantity: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const WasteLogSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    // null bila waste berasal dari stok pusat.
    branchId: { type: Schema.Types.ObjectId, ref: "Branch", default: null },
    location: { type: String, enum: ["branch", "central"], default: "branch" },
    inventoryItemId: { type: Schema.Types.ObjectId, default: null },
    purchaseItemId: { type: Schema.Types.ObjectId, default: null },
    itemName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
    // Jumlah (dalam usageUnit) yang sudah dibatalkan/dikembalikan ke stok.
    undoneQty: { type: Number, default: 0, min: 0 },
    batchAllocations: { type: [CentralWasteBatchAllocationSchema], default: [] },
    unit: { type: String, default: "" },
    reason: {
      type: String,
      enum: ["expired", "spoiled", "damaged", "overproduction", "other"],
      default: "other",
    },
    costAmount: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

WasteLogSchema.index({ accountId: 1, branchId: 1, createdAt: -1 });
WasteLogSchema.index({ accountId: 1, location: 1, createdAt: -1 });

export default models.WasteLog || model("WasteLog", WasteLogSchema);
