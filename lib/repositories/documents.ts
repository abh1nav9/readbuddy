import { Types } from "mongoose";

import type { DocumentDetail, DocumentSummary } from "@/lib/annotation/types";
import { connectToDatabase } from "@/lib/db";
import { AnnotationModel } from "@/lib/models/Annotation";
import { DocumentModel } from "@/lib/models/Document";
import { ProjectModel } from "@/lib/models/Project";

const assertObjectId = (id: string, label = "id"): void => {
  if (!Types.ObjectId.isValid(id)) {
    throw new Error(`Invalid ${label}`);
  }
};

const optionalString = (value: string | null | undefined): string | undefined => value ?? undefined;
const optionalNumber = (value: number | null | undefined): number | undefined => value ?? undefined;
const toIdString = (
  value: unknown,
  label: string,
  fallback?: string,
): string => {
  if (value instanceof Types.ObjectId) {
    return value.toHexString();
  }

  if (typeof value === "string" && value.trim().length > 0) {
    return value;
  }

  if (value && typeof value === "object") {
    const candidate = value as { toString?: () => string };
    const normalized = typeof candidate.toString === "function" ? String(candidate.toString()).trim() : "";
    if (normalized.length > 0 && normalized !== "[object Object]") {
      return normalized;
    }
  }

  if (fallback && fallback.trim().length > 0) {
    return fallback;
  }

  throw new Error(`Missing ${label}`);
};

const toValidDate = (value: Date | string | number | null | undefined): Date | null => {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === "string" || typeof value === "number") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  return null;
};

const toIsoString = (value: Date | string | number | null | undefined, fallback: Date): string => {
  const parsed = toValidDate(value) ?? fallback;
  return parsed.toISOString();
};

const optionalIdString = (value: unknown, label: string): string | undefined => {
  if (value === null || value === undefined || value === "") {
    return undefined;
  }

  return toIdString(value, label);
};

const resolveProjectIdForUser = async (
  userId: string,
  projectId: string | null | undefined,
): Promise<string | null> => {
  const normalized = typeof projectId === "string" ? projectId.trim() : "";
  if (!normalized) {
    return null;
  }

  assertObjectId(normalized, "project id");
  const owned = await ProjectModel.exists({ _id: normalized, userId });
  if (!owned) {
    throw new Error("Project not found");
  }

  return normalized;
};

const toSummary = (doc: {
  _id?: Types.ObjectId | string | null;
  userId?: Types.ObjectId | string | null;
  projectId?: Types.ObjectId | string | null;
  title: string;
  type: "pdf" | "url";
  source: string;
  sourceUrl?: string | null;
  fileName?: string | null;
  lastOpenedAt?: Date | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}, options?: { fallbackUserId?: string }): DocumentSummary => ({
  _id: toIdString(doc._id, "document id"),
  userId: toIdString(doc.userId, "user id", options?.fallbackUserId),
  projectId: optionalIdString(doc.projectId, "project id"),
  title: doc.title,
  type: doc.type,
  source: doc.source,
  sourceUrl: optionalString(doc.sourceUrl),
  fileName: optionalString(doc.fileName),
  lastOpenedAt: toIsoString(doc.lastOpenedAt, new Date()),
  createdAt: toIsoString(doc.createdAt, toValidDate(doc.lastOpenedAt) ?? new Date()),
  updatedAt: toIsoString(doc.updatedAt, toValidDate(doc.lastOpenedAt) ?? new Date()),
});

const toDetail = (doc: {
  _id?: Types.ObjectId | string | null;
  userId?: Types.ObjectId | string | null;
  projectId?: Types.ObjectId | string | null;
  title: string;
  type: "pdf" | "url";
  source: string;
  sourceUrl?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  pageCount?: number | null;
  html?: string | null;
  lastOpenedAt?: Date | string | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
}, options?: { fallbackUserId?: string }): DocumentDetail => ({
  _id: toIdString(doc._id, "document id"),
  userId: toIdString(doc.userId, "user id", options?.fallbackUserId),
  projectId: optionalIdString(doc.projectId, "project id"),
  title: doc.title,
  type: doc.type,
  source: doc.source,
  sourceUrl: optionalString(doc.sourceUrl),
  fileName: optionalString(doc.fileName),
  mimeType: optionalString(doc.mimeType),
  fileSize: optionalNumber(doc.fileSize),
  pageCount: optionalNumber(doc.pageCount),
  html: optionalString(doc.html),
  lastOpenedAt: toIsoString(doc.lastOpenedAt, new Date()),
  createdAt: toIsoString(doc.createdAt, toValidDate(doc.lastOpenedAt) ?? new Date()),
  updatedAt: toIsoString(doc.updatedAt, toValidDate(doc.lastOpenedAt) ?? new Date()),
});

export const listDocumentsForUser = async (userId: string): Promise<DocumentSummary[]> => {
  assertObjectId(userId, "user id");
  await connectToDatabase();

  const docs = await DocumentModel.find(
    { userId },
    {
      userId: 1,
      projectId: 1,
      title: 1,
      type: 1,
      source: 1,
      sourceUrl: 1,
      fileName: 1,
      lastOpenedAt: 1,
      createdAt: 1,
      updatedAt: 1,
    },
  )
    .sort({ lastOpenedAt: -1 })
    .lean();

  return docs.map((doc) =>
    toSummary({
      _id: doc._id,
      userId: doc.userId,
      projectId: doc.projectId,
      title: doc.title,
      type: doc.type,
      source: doc.source,
      sourceUrl: doc.sourceUrl,
      fileName: doc.fileName,
      lastOpenedAt: doc.lastOpenedAt,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    }),
  );
};

export const createPdfDocument = async (
  userId: string,
  input: {
    title: string;
    fileName: string;
    mimeType: string;
    fileSize: number;
    pdfData: Buffer;
    projectId?: string | null;
  },
): Promise<DocumentSummary> => {
  assertObjectId(userId, "user id");
  await connectToDatabase();

  const projectId = await resolveProjectIdForUser(userId, input.projectId);
  const now = new Date();
  const doc = await DocumentModel.create({
    userId,
    projectId: projectId ?? undefined,
    type: "pdf",
    title: input.title,
    source: input.fileName,
    fileName: input.fileName,
    mimeType: input.mimeType,
    fileSize: input.fileSize,
    pdfData: input.pdfData,
    lastOpenedAt: now,
  });

  return toSummary({
    _id: doc._id,
    userId: doc.userId,
    projectId: doc.projectId,
    title: doc.title,
    type: doc.type,
    source: doc.source,
    sourceUrl: doc.sourceUrl,
    fileName: doc.fileName,
    lastOpenedAt: doc.lastOpenedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }, { fallbackUserId: userId });
};

export const createUrlDocument = async (
  userId: string,
  input: {
    title: string;
    sourceUrl: string;
    html: string;
    projectId?: string | null;
  },
): Promise<DocumentSummary> => {
  assertObjectId(userId, "user id");
  await connectToDatabase();

  const projectId = await resolveProjectIdForUser(userId, input.projectId);
  const now = new Date();
  const doc = await DocumentModel.create({
    userId,
    projectId: projectId ?? undefined,
    type: "url",
    title: input.title,
    source: input.sourceUrl,
    sourceUrl: input.sourceUrl,
    html: input.html,
    lastOpenedAt: now,
  });

  return toSummary({
    _id: doc._id,
    userId: doc.userId,
    projectId: doc.projectId,
    title: doc.title,
    type: doc.type,
    source: doc.source,
    sourceUrl: doc.sourceUrl,
    fileName: doc.fileName,
    lastOpenedAt: doc.lastOpenedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }, { fallbackUserId: userId });
};

export const getDocumentById = async (
  userId: string,
  documentId: string,
  options?: { touch?: boolean },
): Promise<DocumentDetail | null> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();

  const touch = options?.touch ?? true;

  const doc = touch
    ? await DocumentModel.findOneAndUpdate(
        { _id: documentId, userId },
        { $set: { lastOpenedAt: new Date() } },
        {
          new: true,
          projection: {
            userId: 1,
            projectId: 1,
            title: 1,
            type: 1,
            source: 1,
            sourceUrl: 1,
            fileName: 1,
            mimeType: 1,
            fileSize: 1,
            pageCount: 1,
            html: 1,
            lastOpenedAt: 1,
            createdAt: 1,
            updatedAt: 1,
          },
          lean: true,
        },
      )
    : await DocumentModel.findOne(
        { _id: documentId, userId },
        {
          userId: 1,
          projectId: 1,
          title: 1,
          type: 1,
          source: 1,
          sourceUrl: 1,
          fileName: 1,
          mimeType: 1,
          fileSize: 1,
          pageCount: 1,
          html: 1,
          lastOpenedAt: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      ).lean();

  if (!doc) {
    return null;
  }

  return toDetail({
    _id: doc._id,
    userId: doc.userId,
    projectId: doc.projectId,
    title: doc.title,
    type: doc.type,
    source: doc.source,
    sourceUrl: doc.sourceUrl,
    fileName: doc.fileName,
    mimeType: doc.mimeType,
    fileSize: doc.fileSize,
    pageCount: doc.pageCount,
    html: doc.html,
    lastOpenedAt: doc.lastOpenedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  }, { fallbackUserId: userId });
};

export const updateDocumentProject = async (
  userId: string,
  documentId: string,
  projectId: string | null,
): Promise<DocumentSummary | null> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();

  const normalizedProjectId = await resolveProjectIdForUser(userId, projectId);
  const doc = await DocumentModel.findOneAndUpdate(
    { _id: documentId, userId },
    {
      $set: {
        projectId: normalizedProjectId ?? null,
        updatedAt: new Date(),
      },
    },
    {
      new: true,
      projection: {
        userId: 1,
        projectId: 1,
        title: 1,
        type: 1,
        source: 1,
        sourceUrl: 1,
        fileName: 1,
        lastOpenedAt: 1,
        createdAt: 1,
        updatedAt: 1,
      },
      lean: true,
    },
  );

  if (!doc) {
    return null;
  }

  return toSummary(
    {
      _id: doc._id,
      userId: doc.userId,
      projectId: doc.projectId,
      title: doc.title,
      type: doc.type,
      source: doc.source,
      sourceUrl: doc.sourceUrl,
      fileName: doc.fileName,
      lastOpenedAt: doc.lastOpenedAt,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
    },
    { fallbackUserId: userId },
  );
};

export const getPdfBinary = async (
  userId: string,
  documentId: string,
): Promise<{ pdfData: Buffer; mimeType?: string; fileName?: string } | null> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();

  const doc = await DocumentModel.findOne({ _id: documentId, userId })
    .select("+pdfData mimeType fileName")
    .lean();

  if (!doc?.pdfData) {
    return null;
  }

  const pdfDataBuffer = Buffer.isBuffer(doc.pdfData)
    ? doc.pdfData
    : Buffer.from((doc.pdfData as { buffer: ArrayBufferLike }).buffer);

  return {
    pdfData: pdfDataBuffer,
    mimeType: optionalString(doc.mimeType),
    fileName: optionalString(doc.fileName),
  };
};

export const touchDocument = async (userId: string, documentId: string): Promise<void> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();
  await DocumentModel.findOneAndUpdate(
    { _id: documentId, userId },
    { $set: { updatedAt: new Date(), lastOpenedAt: new Date() } },
  ).lean();
};

export const deleteDocumentById = async (userId: string, documentId: string): Promise<boolean> => {
  assertObjectId(userId, "user id");
  assertObjectId(documentId, "document id");
  await connectToDatabase();

  const deleted = await DocumentModel.findOneAndDelete({ _id: documentId, userId }).lean();
  if (!deleted) {
    return false;
  }

  await AnnotationModel.deleteMany({ userId, documentId });
  return true;
};
