import { Schema, model, models } from "mongoose";

const PromotionSchema = new Schema(
  {
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    branchId: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    description: {
      type: String,
      default: "",
    },
    code: {
      type: String,
      default: "",
      trim: true,
    },
    discountType: {
      type: String,
      enum: ["percentage", "fixed_amount"],
      required: true,
    },
    discountValue: {
      type: Number,
      required: true,
      min: 0,
    },
    applyTo: {
      type: String,
      enum: ["entire_bill", "specific_items"],
      required: true,
    },
    eligibleItems: {
      type: [String], // Array of menuId
      default: [],
    },
    minPurchaseAmount: {
      type: Number,
      default: 0,
    },
    maxDiscountAmount: {
      type: Number,
      default: 0, // 0 means no maximum limit
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

PromotionSchema.index({ accountId: 1, branchId: 1, isActive: 1 });
PromotionSchema.index({ accountId: 1, branchId: 1, code: 1 });

export default models.Promotion || model("Promotion", PromotionSchema);
