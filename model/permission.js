import { Schema, model, models } from "mongoose";

const PermissionSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
    },
    groupName: {
      type: String,
      required: true,
    },
    groupId: {
      type: Schema.Types.ObjectId,
      ref: "PermissionGroup",
      required: true,
    }
  },
  { timestamps: true }
);

const permission = models.Permission || model(
  "Permission",
  PermissionSchema
);

export {
  permission
}
