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
    paidQuantity: {
      type: Number,
      default: 0,
      min: 0,
    },
    servedQuantity: {
      type: Number,
      default: 0,
      min: 0,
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
    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    additionals: [
      {
        name: { type: String, required: true },
        price: { type: Number, required: true, min: 0 },
        unitPrice: { type: Number, default: 0 },
        quantity: { type: Number, default: 1, min: 1 },
        usageUnit: { type: String, default: "" },
        stockUnit: { type: String, default: "" },
        conversionValue: { type: Number, default: 1 },
      },
    ],
    status: {
      type: String,
      enum: ["pending", "preparing", "ready", "served"],
      default: "pending",
    },
    kitchenStation: {
      type: String,
      default: "kitchen", // Snapshot station menu: "kitchen" atau "bar"
    },
    preparedAt: {
      type: Date,
      default: null,
    },
    servedAt: {
      type: Date,
      default: null,
    },
    taxIncluded: {
      type: Boolean,
      default: false,
    },
    // Snapshot pajak menu saat item dipesan; tanpa ini pajak spesifik menu
    // terbuang saat order disimpan dan dihitung ulang memakai pajak global.
    taxes: {
      type: [
        {
          name: { type: String, required: true },
          percentage: { type: Number, required: true },
        }
      ],
      default: undefined,
    },
    // Field untuk melacak asal item saat proses merge tabel
    // Kosong = item asli dari order ini. Terisi = item yang dipindahkan dari order lain.
    mergedFromOrderId: {
      type: String,
      default: "",
    },
    mergedFromTableName: {
      type: String,
      default: "",
    },
  },
  { _id: true }
);

const PaymentTransactionSchema = new Schema(
  {
    method: {
      type: String,
      enum: ["cash", "credit_card", "debit_card", "qris", "e_wallet", "other"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    referenceId: {
      type: String,
      default: "",
    },
    seatNos: {
      type: [Number],
      default: [],
    },
    itemsPaid: {
      type: [
        {
          menuId: { type: String, required: true },
          seat: { type: Number, default: 1 },
          quantity: { type: Number, required: true, min: 1 },
        }
      ],
      default: [],
    },
    cashTendered: {
      type: Number,
      default: 0,
    },
    cashChange: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

const VoidedItemSchema = new Schema(
  {
    menuId: { type: String, required: true },
    menuName: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    price: { type: Number, required: true, min: 0 },
    voidReason: { type: String, required: true },
    voidedBy: { type: String, required: true }, // staffId
    voidedAt: { type: Date, default: Date.now },
    inventoryAction: { type: String, enum: ["return", "waste", "none"], default: "none" }
  },
  { _id: true }
);

const RefundTransactionSchema = new Schema(
  {
    amount: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true },
    refundedBy: { type: String, required: true }, // staffId
    refundMethod: { type: String, default: "cash" },
    refundedAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const AppliedPromotionSchema = new Schema(
  {
    promotionId: { type: String, required: true },
    name: { type: String, required: true },
    type: { type: String, enum: ["percentage", "fixed_amount"], required: true },
    value: { type: Number, required: true },
    amountDeducted: { type: Number, required: true, min: 0 },
  },
  { _id: true }
);

const SeatPaymentSchema = new Schema(
  {
    seatNo: {
      type: Number,
      required: true,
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
    paidAmount: {
      type: Number,
      default: 0,
    },
    midtransTransactionId: {
      type: String,
      default: "",
    },
    midtransOrderId: {
      type: String,
      default: "",
    },
    midtransStatus: {
      type: String,
      enum: ["", "pending", "settled", "failed"],
      default: "",
    },
    failedReason: {
      type: String,
      default: "",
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
    shiftId: {
      type: String,
      default: "",
    },
    clientOrderId: {
      type: String,
      default: "",
      trim: true,
    },
    orderNumber: {
      type: String,
      default: "",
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
      enum: ["draft", "active", "partially_paid", "completed", "voided", "refunded"],
      default: "draft",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "partial", "paid", "refunded"],
      default: "unpaid",
    },
    seatPayments: {
      type: [SeatPaymentSchema],
      default: [],
    },
    payments: {
      type: [PaymentTransactionSchema],
      default: [],
    },
    appliedPromotions: {
      type: [AppliedPromotionSchema],
      default: [],
    },
    voidedItems: {
      type: [VoidedItemSchema],
      default: [],
    },
    refunds: {
      type: [RefundTransactionSchema],
      default: [],
    },
    items: {
      type: [OrderItemSchema],
      default: [],
    },
    subtotal: {
      type: Number,
      default: 0,
    },
    totalDiscountAmount: {
      type: Number,
      default: 0,
    },
    taxes: {
      type: [
        {
          name: { type: String, required: true },
          percentage: { type: Number, required: true },
          amount: { type: Number, required: true },
        }
      ],
      default: [],
    },
    serviceCharges: {
      type: [
        {
          name: { type: String, required: true },
          percentage: { type: Number, required: true },
          amount: { type: Number, required: true },
        }
      ],
      default: [],
    },
    totalAmount: {
      type: Number,
      default: 0,
    },
    pendingNonCash: {
      referenceId: { type: String, default: "" },
      staffId: { type: String, default: "" },
      shiftId: { type: String, default: "" },
      amount: { type: Number, default: 0 },
      createdAt: { type: Date, default: null },
    },
    notes: {
      type: String,
      default: "",
    },
    // Sumber pesanan: staff, self-order pelanggan (QR), atau reservasi
    source: {
      type: String,
      enum: ["staff", "self_order", "reservation"],
      default: "staff",
    },
    customerName: {
      type: String,
      default: "",
    },
    customerPhone: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

OrderSchema.index({ accountId: 1, branchId: 1, status: 1 });
OrderSchema.index({ clientOrderId: 1 }, { sparse: true, unique: false });
OrderSchema.index({ accountId: 1, branchId: 1, tableId: 1, status: 1 });

export default models.Order || model("Order", OrderSchema);
