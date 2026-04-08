import { InferSchemaType, Model, Schema, model, models } from "mongoose";

const projectSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
  },
  {
    timestamps: true,
  },
);

projectSchema.index({ userId: 1, name: 1 });

export type StoredProject = InferSchemaType<typeof projectSchema>;

export const ProjectModel: Model<StoredProject> =
  (models.Project as Model<StoredProject> | undefined) ??
  model<StoredProject>("Project", projectSchema);
