import { Schema, model, models } from "mongoose";

const InventoryItemSchema = new Schema(
  {
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    branchId: {
      type: Schema.Types.ObjectId,
      ref: 'Branch',
      required: true,
    },
    // Item pusat dari module Purchase; item cabang selalu terdaftar dari sini.
    purchaseItemId: {
      type: Schema.Types.ObjectId,
      ref: 'PurchaseItem',
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    stockUnit: {
      type: String,
      required: true,
      trim: true,
    },
    usageUnit: {
      type: String,
      required: true,
      trim: true,
    },
    conversionValue: {
      type: Number,
      required: true,
      min: 1,
    },
    stockQty: {
      type: Number,
      default: 0,
    },
    usageQty: {
      type: Number,
      default: 0,
    },
    hasExpiry: {
      type: Boolean,
      default: true,
    },
    isContinuousWeight: {
      type: Boolean,
      default: false,
    },
    // Harga pokok per satuan pakai (usageUnit). Dipakai untuk laporan HPP.
    costPerUsageUnit: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Batas minimum (dalam usageUnit). Selama usageQty <= reorderPoint,
    // bahan muncul di peringatan stok menipis. 0 berarti belum diatur.
    reorderPoint: {
      type: Number,
      default: 0,
      min: 0,
    },
    // Bahan ini bisa dipilih sebagai tambahan (additional menu) saat memesan.
    availableAsAdditional: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

InventoryItemSchema.index({ accountId: 1, branchId: 1, name: 1 }, { unique: true });
InventoryItemSchema.index({ purchaseItemId: 1, branchId: 1 }, { unique: true, sparse: true });

const inventoryItem = models.InventoryItem || model("InventoryItem", InventoryItemSchema);

export {
  inventoryItem
}
