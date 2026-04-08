import { Types } from "mongoose";
import sanitizeHtml from "sanitize-html";

import type {
  AnnotationContent,
  AnnotationInput,
  AnnotationMetadata,
  AnnotationRecord,
} from "@/lib/annotation/types";
import { connectToDatabase } from "@/lib/db";
import { AnnotationModel } from "@/lib/models/Annotation";
import { DocumentModel } from "@/lib/models/Document";
import { touchDocument } from "@/lib/repositories/documents";

const assertObjectId = (id: string, label = "id"): void => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ${label}`);
  }
};

const sanitizeNoteHtml = (input: string): string =>
  sanitizeHtml(input, {
    allowedTags: ["p", "strong", "em", "b", "i", "ul", "ol", "li", "br", "a", "code"],
    allowedAttributes: {
      a: ["href", "target", "rel"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    transformTags: {
      a: sanitizeHtml.simpleTransform("a", {
        target: "_blank",
        rel: "noopener noreferrer",
      }),
    },
  });

const sanitizeContent = (content: AnnotationContent): AnnotationContent => {
  if (typeof content.richText === "string") {
    return {
      ...content,
      richText: sanitizeNoteHtml(content.richText),
    };
  }

  return content;
};

const toRecord = (annotation: {
  _id: Types.ObjectId;
  documentId: Types.ObjectId;
  userId: Types.ObjectId;
  type: "highlight" | "drawing" | "note";
  color?: string | null;
  anchor: unknown;
  content: AnnotationContent;
  metadata?: AnnotationMetadata | null;
  createdAt: Date;
  updatedAt: Date;
}): AnnotationRecord => ({
  _id: annotation._id.toString(),
  documentId: annotation.documentId.toString(),
  userId: annotation.userId.toString(),
  type: annotation.type,
  color: annotation.color ?? undefined,
  anchor: annotation.anchor as AnnotationRecord["anchor"],
  content: annotation.content,
  metadata: annotation.metadata ?? undefined,
  createdAt: annotation.createdAt.toISOString(),
  updatedAt: annotation.updatedAt.toISOString(),
});

const assertDocumentOwnership = async (userId: string, documentId: string): Promise<void> => {
  const owned = await DocumentModel.exists({ _id: documentId, userId });
  if (!owned) {
    throw new Error("Document not found");
  }
};

export const listAnnotationsForDocument = async (
  userId: string,
  documentId: string,
): Promise<AnnotationRecord[]> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();

  const annotations = await AnnotationModel.find({ userId, documentId })
    .sort({ createdAt: 1 })
    .lean();

  return annotations.map((annotation) =>
    toRecord({
      _id: annotation._id,
      documentId: annotation.documentId,
      userId: annotation.userId,
      type: annotation.type,
      color: annotation.color,
      anchor: annotation.anchor,
      content: annotation.content,
      metadata: annotation.metadata,
      createdAt: annotation.createdAt,
      updatedAt: annotation.updatedAt,
    }),
  );
};

export const createAnnotation = async (
  userId: string,
  documentId: string,
  input: AnnotationInput,
): Promise<AnnotationRecord> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();
  await assertDocumentOwnership(userId, documentId);

  const annotation = await AnnotationModel.create({
    userId,
    documentId,
    type: input.type,
    color: input.color,
    anchor: input.anchor,
    content: sanitizeContent(input.content),
    metadata: input.metadata,
  });

  await touchDocument(userId, documentId);

  return toRecord({
    _id: annotation._id,
    documentId: annotation.documentId,
    userId: annotation.userId,
    type: annotation.type,
    color: annotation.color,
    anchor: annotation.anchor,
    content: annotation.content,
    metadata: annotation.metadata,
    createdAt: annotation.createdAt,
    updatedAt: annotation.updatedAt,
  });
};

export const updateAnnotation = async (
  userId: string,
  annotationId: string,
  input: Partial<Pick<AnnotationInput, "anchor" | "content" | "color" | "metadata">>,
): Promise<AnnotationRecord | null> => {
  assertObjectId(userId, "user id");
  assertObjectId(annotationId, "annotation id");
  await connectToDatabase();

  const updatePayload: {
    anchor?: unknown;
    content?: AnnotationContent;
    color?: string;
    metadata?: AnnotationMetadata;
  } = {};

  if (input.anchor) {
    updatePayload.anchor = input.anchor;
  }

  if (input.content) {
    updatePayload.content = sanitizeContent(input.content);
  }

  if (input.color) {
    updatePayload.color = input.color;
  }

  if (input.metadata) {
    updatePayload.metadata = input.metadata;
  }

  const annotation = await AnnotationModel.findOneAndUpdate(
    { _id: annotationId, userId },
    {
      $set: updatePayload,
    },
    {
      new: true,
    },
  );

  if (!annotation) {
    return null;
  }

  await touchDocument(userId, annotation.documentId.toString());

  return toRecord({
    _id: annotation._id,
    documentId: annotation.documentId,
    userId: annotation.userId,
    type: annotation.type,
    color: annotation.color,
    anchor: annotation.anchor,
    content: annotation.content,
    metadata: annotation.metadata,
    createdAt: annotation.createdAt,
    updatedAt: annotation.updatedAt,
  });
};

export const deleteAnnotation = async (userId: string, annotationId: string): Promise<boolean> => {
  assertObjectId(userId, "user id");
  assertObjectId(annotationId, "annotation id");
  await connectToDatabase();

  const annotation = await AnnotationModel.findOneAndDelete({ _id: annotationId, userId }).lean();

  if (!annotation) {
    return false;
  }

  await touchDocument(userId, annotation.documentId.toString());
  return true;
};
