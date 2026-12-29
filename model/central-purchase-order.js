import { Schema, model, models } from "mongoose";

const CentralPurchaseOrderSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    poNumber: { type: String, required: true, trim: true },
    supplier: { type: String, default: "", trim: true },
    purchaseDate: { type: Date, default: Date.now },
    notes: { type: String, default: "" },
    totalAmount: { type: Number, default: 0, min: 0 },
    purchaseIds: [{ type: Schema.Types.ObjectId, ref: "Purchase" }],
    createdBy: { type: String, default: "" },
  },
  { timestamps: true }
);

CentralPurchaseOrderSchema.index({ accountId: 1, poNumber: 1 }, { unique: true });
CentralPurchaseOrderSchema.index({ accountId: 1, purchaseDate: -1 });

export default models.CentralPurchaseOrder || model("CentralPurchaseOrder", CentralPurchaseOrderSchema);
