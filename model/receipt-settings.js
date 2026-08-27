import { Schema, model, models } from "mongoose";

const SocialMediaSchema = new Schema(
  {
    platform: { type: String, required: true }, // e.g., "Instagram", "Facebook", "Website"
    handle: { type: String, required: true }, // e.g., "@lerynpos", "www.leryn.com"
  },
  { _id: false }
);

const ReceiptSettingsSchema = new Schema(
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
    logoUrl: {
      type: String,
      default: "",
    },
    showLogo: {
      type: Boolean,
      default: false,
    },
    headerText: {
      type: String,
      default: "", // Can contain address, phone, NPWP
    },
    footerText: {
      type: String,
      default: "Terima kasih atas kunjungan Anda!", // Thank you note, WiFi password, etc.
    },
    printerWidth: {
      type: String,
      enum: ["58mm", "80mm", "digital"],
      default: "58mm", // Important for character spacing in receipt generation
    },
    socialMedia: {
      type: [SocialMediaSchema],
      default: [],
    },
    printTaxBreakdown: {
      type: Boolean,
      default: true, // Whether to show subtotal + PB1 + Service, or just Grand Total
    },
    printKitchenTicket: {
      type: Boolean,
      default: false, // Whether POS automatically prints physical kitchen ticket on order
    },
  },
  {
    timestamps: true,
  }
);

ReceiptSettingsSchema.index({ accountId: 1, branchId: 1 }, { unique: true });

export default models.ReceiptSettings || model("ReceiptSettings", ReceiptSettingsSchema);
