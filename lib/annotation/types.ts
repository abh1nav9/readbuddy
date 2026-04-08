export type DocumentType = "pdf" | "url";

export type AnnotationType = "highlight" | "drawing" | "note";

export type ToolMode = "select" | "draw";

export interface PdfRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DrawingPoint {
  x: number;
  y: number;
}

export interface DrawingStroke {
  id: string;
  color: string;
  width: number;
  points: DrawingPoint[];
}

export interface PdfAnchor {
  engine: "pdf";
  page: number;
  rects?: PdfRect[];
  point?: DrawingPoint;
  quote?: string;
}

export interface WebRangeAnchor {
  engine: "web";
  mode: "range";
  startPath: number[];
  startOffset: number;
  endPath: number[];
  endOffset: number;
  quote?: string;
}

export interface WebPointAnchor {
  engine: "web";
  mode: "point";
  x: number;
  y: number;
}

export type AnnotationAnchor = PdfAnchor | WebRangeAnchor | WebPointAnchor;

export interface AnnotationContent {
  text?: string;
  richText?: string;
  strokes?: DrawingStroke[];
}

export interface AnnotationMetadata {
  strokes?: DrawingStroke[];
  quote?: string;
  [key: string]: unknown;
}

export interface AnnotationRecord {
  _id: string;
  documentId: string;
  userId: string;
  type: AnnotationType;
  color?: string;
  anchor: AnnotationAnchor;
  content: AnnotationContent;
  metadata?: AnnotationMetadata;
  createdAt: string;
  updatedAt: string;
}

export interface AnnotationInput {
  type: AnnotationType;
  color?: string;
  anchor: AnnotationAnchor;
  content: AnnotationContent;
  metadata?: AnnotationMetadata;
}

export interface DocumentSummary {
  _id: string;
  userId: string;
  projectId?: string;
  title: string;
  type: DocumentType;
  source: string;
  sourceUrl?: string;
  fileName?: string;
  lastOpenedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface DocumentDetail extends DocumentSummary {
  html?: string;
  pageCount?: number;
  mimeType?: string;
  fileSize?: number;
}

export interface ProjectRecord {
  _id: string;
  userId: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}
