import { Schema, model, models } from "mongoose";

const PrinterSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    name: { type: String, required: true, trim: true },
    host: { type: String, required: true, trim: true },
    port: { type: Number, default: 9100 },
    station: {
      type: String,
      enum: ["receipt", "kitchen", "bar"],
      default: "kitchen",
    },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

PrinterSchema.index({ accountId: 1, branchId: 1, station: 1 });

export default models.Printer || model("Printer", PrinterSchema);
