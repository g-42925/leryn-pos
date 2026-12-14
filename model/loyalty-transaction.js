import { Schema, model, models } from "mongoose";

const LoyaltyTransactionSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    customerId: { type: Schema.Types.ObjectId, required: true },
    orderId: { type: String, default: "" },
    type: {
      type: String,
      enum: ["earn", "redeem", "adjust"],
      required: true,
    },
    points: { type: Number, required: true },
    balanceAfter: { type: Number, default: 0 },
    note: { type: String, default: "" },
  },
  { timestamps: true }
);

LoyaltyTransactionSchema.index({ accountId: 1, customerId: 1, createdAt: -1 });
LoyaltyTransactionSchema.index({ accountId: 1, orderId: 1 }, { sparse: true });

export default models.LoyaltyTransaction || model("LoyaltyTransaction", LoyaltyTransactionSchema);
