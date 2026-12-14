import { Schema, model, models } from "mongoose";

/**
 * Antrean relay offline yang disimpan permanen. TTL 72 jam: cukup untuk
 * perangkat waitress yang lama offline, lalu dibersihkan otomatis.
 */
const OfflineRelaySchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    accountId: { type: String, required: true, trim: true },
    branchId: { type: String, default: "" },
    clientOrderId: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    relayedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, default: () => new Date(Date.now() + 72 * 60 * 60 * 1000) },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

OfflineRelaySchema.index({ accountId: 1, createdAt: -1 });
OfflineRelaySchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default models.OfflineRelay || model("OfflineRelay", OfflineRelaySchema);
