import { InferSchemaType, Model, Schema, model, models } from "mongoose";

const annotationSchema = new Schema(
  {
    documentId: {
      type: Schema.Types.ObjectId,
      ref: "Document",
      required: true,
      index: true,
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: ["highlight", "drawing", "note"],
      required: true,
      index: true,
    },
    anchor: {
      type: Schema.Types.Mixed,
      required: true,
    },
    color: {
      type: String,
      trim: true,
    },
    content: {
      type: Schema.Types.Mixed,
      required: true,
      default: {},
    },
    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  },
);

annotationSchema.index({ userId: 1, documentId: 1, updatedAt: -1 });

export type StoredAnnotation = InferSchemaType<typeof annotationSchema>;

export const AnnotationModel: Model<StoredAnnotation> =
  (models.Annotation as Model<StoredAnnotation> | undefined) ??
  model<StoredAnnotation>("Annotation", annotationSchema);
