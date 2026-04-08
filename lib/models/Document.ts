import { InferSchemaType, Model, Schema, model, models } from "mongoose";

import type { DocumentType } from "@/lib/annotation/types";

const documentSchema = new Schema(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    projectId: {
      type: Schema.Types.ObjectId,
      ref: "Project",
      index: true,
    },
    type: {
      type: String,
      enum: ["pdf", "url"],
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    source: {
      type: String,
      required: true,
      trim: true,
    },
    sourceUrl: {
      type: String,
      trim: true,
    },
    fileName: {
      type: String,
      trim: true,
    },
    mimeType: {
      type: String,
      trim: true,
    },
    fileSize: {
      type: Number,
    },
    pageCount: {
      type: Number,
    },
    lastOpenedAt: {
      type: Date,
      required: true,
      default: Date.now,
      index: true,
    },
    html: {
      type: String,
    },
    pdfData: {
      type: Buffer,
      select: false,
    },
  },
  {
    timestamps: true,
  },
);

documentSchema.index({ userId: 1, lastOpenedAt: -1 });

export type StoredDocumentType = DocumentType;
export type StoredDocument = InferSchemaType<typeof documentSchema>;

const existingDocumentModel = models.Document as Model<StoredDocument> | undefined;
const hasExpectedSchema =
  Boolean(existingDocumentModel?.schema.path("userId")) &&
  Boolean(existingDocumentModel?.schema.path("projectId")) &&
  Boolean(existingDocumentModel?.schema.path("source")) &&
  Boolean(existingDocumentModel?.schema.path("lastOpenedAt"));

if (existingDocumentModel && !hasExpectedSchema) {
  delete models.Document;
}

export const DocumentModel: Model<StoredDocument> =
  (models.Document as Model<StoredDocument> | undefined) ??
  model<StoredDocument>("Document", documentSchema);
