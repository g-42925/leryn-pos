import { Schema, model, models } from "mongoose";

const PreparedIngredientSchema = new Schema(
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
    // Satuan stok, mis. KG atau PCS
    unit: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    // Satuan pakai di recipe, mis. G atau ML
    usageUnit: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
    },
    // 1 unit = conversionValue usageUnit (mis. 1 KG = 1000 G)
    conversionValue: {
      type: Number,
      required: true,
      min: 0.000001,
    },
    // Harga pasti per satuan pakai (mis. Rp300 per gram)
    price: {
      type: Number,
      required: true,
      min: 0,
    },
    // Bahan mentah acuan (PurchaseItem) untuk referensi HPP saat ini
    sourcePurchaseItemId: {
      type: Schema.Types.ObjectId,
      ref: "PurchaseItem",
      default: null,
    },
  },
  { timestamps: true }
);

PreparedIngredientSchema.index({ accountId: 1, name: 1 }, { unique: true });

// Model yang di-cache dev server bisa masih memakai skema lama tanpa field baru;
// buang agar field seperti sourcePurchaseItemId tidak ikut terbuang saat disimpan.
if (models.PreparedIngredient && !models.PreparedIngredient.schema.path("sourcePurchaseItemId")) {
  delete models.PreparedIngredient;
}

export default models.PreparedIngredient || model("PreparedIngredient", PreparedIngredientSchema);
