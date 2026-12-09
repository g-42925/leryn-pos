import { Schema, model, models } from "mongoose";

const CashTransactionSchema = new Schema(
  {
    type: {
      type: String,
      enum: ["in", "out"],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    reason: {
      type: String,
      required: true,
    },
    time: {
      type: Date,
      default: Date.now,
    }
  },
  { _id: true }
);

// Non-cash transactions (QRIS, transfer, debit, credit)
// Dicatat terpisah karena tidak masuk ke laci fisik
const NonCashTransactionSchema = new Schema(
  {
    method: {
      type: String,
      required: true, // e.g. "qris", "transfer", "debit", "credit_card"
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    orderId: {
      type: String,
      default: "",
    },
    time: {
      type: Date,
      default: Date.now,
    }
  },
  { _id: true }
);

const ShiftSchema = new Schema(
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
    status: {
      type: String,
      enum: ["open", "closed"],
      default: "open",
    },
    startingCash: {
      type: Number,
      default: 0,
    },
    expectedCash: {
      type: Number,
      default: 0,
    },
    actualCash: {
      type: Number,
      default: 0,
    },
    difference: {
      type: Number,
      default: 0,
    },
    cashDrawerTransactions: {
      type: [CashTransactionSchema],
      default: [],
    },
    nonCashTransactions: {
      type: [NonCashTransactionSchema],
      default: [],
    },
    openedAt: {
      type: Date,
      default: Date.now,
    },
    closedAt: {
      type: Date,
      default: null,
    },
    shiftSummary: {
      type: Object,
      default: null, // Will be populated when shift is closed
    },
    orderCounter: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

ShiftSchema.index({ accountId: 1, branchId: 1, staffId: 1, status: 1 });

export default models.Shift || model("Shift", ShiftSchema);
