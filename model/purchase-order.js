import { Schema, model, models } from "mongoose";

const PurchaseOrderItemSchema = new Schema(
  {
    inventoryItemId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 0.0001 },
    unit: { type: String, default: "" },
    unitCost: { type: Number, default: 0, min: 0 },
    expirationDate: { type: String, default: "" },
  },
  { _id: false }
);

const PurchaseOrderSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    poNumber: { type: String, default: "" },
    supplier: { type: String, default: "", trim: true },
    status: {
      type: String,
      enum: ["draft", "ordered", "received", "cancelled"],
      default: "draft",
    },
    items: { type: [PurchaseOrderItemSchema], default: [] },
    totalAmount: { type: Number, default: 0, min: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    receivedAt: { type: Date, default: null },
    receivedBy: { type: String, default: "" },
  },
  { timestamps: true }
);

PurchaseOrderSchema.index({ accountId: 1, branchId: 1, createdAt: -1 });
PurchaseOrderSchema.index({ accountId: 1, poNumber: 1 }, { unique: true, sparse: true });

export default models.PurchaseOrder || model("PurchaseOrder", PurchaseOrderSchema);
