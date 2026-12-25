import { Schema, model, models } from "mongoose";

const RoleSchema = new Schema(
  {
    accountId: {
      type: String,
      required: true,
      trim: true,
    },
    name: {
      type: String,
      required: true,
    },
    permissions: {
      type: [Schema.Types.ObjectId],
      required: true,
      default: [],
    },
    accessType: {
      type: String,
      enum: ["kasir", "dapur", "waitress", "bar"],
      default: "kasir",
    },
    // Kapabilitas yang benar-benar ditegakkan server action.
    // Tidak diisi (undefined) = pakai default sesuai accessType.
    capabilities: {
      type: [String],
      default: undefined,
    }
  },
  { timestamps: true }
);

RoleSchema.index({ accountId: 1, name: 1 });

const role = models.Role || model(
  "Role",
  RoleSchema
);


export {
  role
}
