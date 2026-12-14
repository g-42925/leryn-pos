import { Schema, model, models } from "mongoose";

const WasteLogSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    inventoryItemId: { type: Schema.Types.ObjectId, required: true },
    itemName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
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

export default models.WasteLog || model("WasteLog", WasteLogSchema);
