import { Schema, model, models } from "mongoose";

const AuditLogSchema = new Schema(
  {
    accountId: { type: String, required: true, trim: true },
    branchId: { type: Schema.Types.ObjectId, default: null },
    actorType: {
      type: String,
      enum: ["admin", "staff", "customer", "system"],
      default: "system",
    },
    actorId: { type: String, default: "" },
    actorName: { type: String, default: "" },
    action: { type: String, required: true, trim: true },
    entity: { type: String, default: "", trim: true },
    entityId: { type: String, default: "" },
    details: { type: Schema.Types.Mixed, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

AuditLogSchema.index({ accountId: 1, createdAt: -1 });
AuditLogSchema.index({ accountId: 1, branchId: 1, action: 1 });

export default models.AuditLog || model("AuditLog", AuditLogSchema);
