import { Schema, model, models } from "mongoose";

const OrderItemSchema = new Schema(
  {
    menuId: {
      type: String,
      required: true,
    },
    menuName: {
      type: String,
      required: true,
    },
    seat: {
      type: Number,
      default: 1,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
    },
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    notes: {
      type: String,
      default: "",
    },
    additionals: [
      {
        name: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
      },
    ],
  },
  { _id: true }
);

const SeatPaymentSchema = new Schema(
  {
    seatNo: {
      type: Number,
      required: true,
    },
    midtransOrderId: {
      type: String,
      default: "",
    },
    subtotal: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["unpaid", "paid"],
      default: "unpaid",
    },
    paidAt: {
      type: Date,
      default: null,
    },
  },
  { _id: false }
);

const OrderSchema = new Schema(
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
    staffId: {
      type: String,
      required: true,
      trim: true,
    },
    pax: {
      type: Number,
      default: 1,
    },
    tableId: {
      type: String,
      default: "",
    },
    tableAreaId: {
      type: String,
      default: "",
    },
    tableName: {
      type: String,
      default: "",
    },
    orderType: {
      type: String,
      enum: ["dine-in", "take-away"],
      default: "dine-in",
    },
    status: {
      type: String,
      enum: ["draft", "active", "partially_paid", "completed"],
      default: "draft",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partial", "paid"],
      default: "unpaid",
    },
    seatPayments: {
      type: [SeatPaymentSchema],
      default: [],
    },
    items: {
      type: [OrderItemSchema],
      default: [],
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    notes: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

OrderSchema.index({ accountId: 1, branchId: 1, status: 1 });
OrderSchema.index({ accountId: 1, branchId: 1, tableId: 1, status: 1 });

export default models.Order || model("Order", OrderSchema);
