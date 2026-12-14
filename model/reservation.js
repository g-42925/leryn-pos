import { Schema, model, models } from "mongoose";

const ReservationSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, required: true },
    tableId: { type: String, default: "" },
    tableName: { type: String, default: "" },
    customerName: { type: String, required: true, trim: true },
    phone: { type: String, default: "", trim: true },
    partySize: { type: Number, default: 2, min: 1 },
    reservedAt: { type: Date, required: true },
    durationMinutes: { type: Number, default: 90 },
    status: {
      type: String,
      enum: ["waiting", "pending", "confirmed", "seated", "completed", "cancelled"],
      default: "pending",
    },
    source: { type: String, enum: ["staff", "public"], default: "staff" },
    queueNumber: { type: Number, default: 0 },
    estimatedWaitMinutes: { type: Number, default: 0 },
    notes: { type: String, default: "" },
    createdBy: { type: String, default: "" },
    createdByName: { type: String, default: "" },
  },
  { timestamps: true }
);

ReservationSchema.index({ accountId: 1, branchId: 1, reservedAt: 1 });
ReservationSchema.index({ accountId: 1, branchId: 1, status: 1 });
ReservationSchema.index({ accountId: 1, branchId: 1, tableId: 1, reservedAt: 1 });

export default models.Reservation || model("Reservation", ReservationSchema);
