import { Schema, model, models } from "mongoose";

const CustomerSchema = new Schema(
  {
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      required: false,
      default: "",
      trim: true,
    },
    loyaltyPoints: {
      type: Number,
      default: 0,
      min: 0,
    },
    active: {
      type: String,
      required: false,
    }
  },
  {
    timestamps: true,
  }
);

CustomerSchema.index({ accountId: 1, branchId: 1, phone: 1 });

export default models.Customer || model("Customer", CustomerSchema);
