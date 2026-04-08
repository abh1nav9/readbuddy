"use client";

import clsx from "clsx";
import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Document, Page, pdfjs } from "react-pdf";

import { DrawingCanvas } from "@/components/annotations/DrawingCanvas";
import { HighlightOverlay } from "@/components/annotations/HighlightOverlay";
import type {
  AnnotationInput,
  AnnotationRecord,
  DrawingStroke,
  PdfRect,
  ToolMode,
} from "@/lib/annotation/types";

import "react-pdf/dist/Page/TextLayer.css";
import "react-pdf/dist/Page/AnnotationLayer.css";

pdfjs.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url,
).toString();

interface PdfViewerProps {
  documentId: string;
  annotations: AnnotationRecord[];
  selectedNoteId: string | null;
  focusNoteId: string | null;
  tool: ToolMode;
  zoom: number;
  onZoomChange: (value: number) => void;
  onCreateAnnotation: (input: AnnotationInput) => Promise<AnnotationRecord | null>;
  onSelectNote: (id: string) => void;
  onDeleteAnnotation?: (id: string) => Promise<void>;
}

interface SelectionPayload {
  page: number;
  rects: PdfRect[];
  quote: string;
  menuX: number;
  menuY: number;
}

interface PageBundle {
  highlights: AnnotationRecord[];
  drawings: DrawingStroke[];
  pointNotes: AnnotationRecord[];
  rangeNotes: AnnotationRecord[];
}

const zoomStep = 0.1;
const minZoom = 0.6;
const maxZoom = 2.2;

const highlightColors = ["#f59e0b", "#14b8a6", "#ef4444", "#60a5fa", "#a78bfa"];

function LazyPdfPage({
  pageNumber,
  zoom,
  highlights,
  drawings,
  pointNotes,
  rangeNotes,
  tool,
  selectedNoteId,
  onStrokeComplete,
  onSelectNote,
  onDeleteHighlight,
  onTrackElement,
}: {
  pageNumber: number;
  zoom: number;
  highlights: AnnotationRecord[];
  drawings: DrawingStroke[];
  pointNotes: AnnotationRecord[];
  rangeNotes: AnnotationRecord[];
  tool: ToolMode;
  selectedNoteId: string | null;
  onStrokeComplete: (page: number, stroke: DrawingStroke) => void;
  onSelectNote: (id: string) => void;
  onDeleteHighlight?: (id: string) => void;
  onTrackElement: (page: number, node: HTMLDivElement | null) => void;
}) {
  const [isVisible, setIsVisible] = useState(pageNumber <= 2);
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = wrapperRef.current;
    if (!node) {
      return;
    }

    onTrackElement(pageNumber, node);
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
        }
      },
      { rootMargin: "1200px 0px 1200px 0px" },
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      onTrackElement(pageNumber, null);
    };
  }, [onTrackElement, pageNumber]);

  return (
    <div className="px-6 py-4">
      <div
        ref={wrapperRef}
        data-pdf-page={pageNumber}
        className={clsx(
          "relative mx-auto w-fit overflow-hidden rounded-md border border-neutral-300 bg-white shadow-md dark:border-neutral-700 dark:bg-neutral-900",
          "transition-opacity duration-300",
          isVisible ? "opacity-100" : "opacity-50",
        )}
      >
        {isVisible ? (
          <Page
            pageNumber={pageNumber}
            scale={zoom}
            renderAnnotationLayer
            renderTextLayer
            loading={<div className="h-[900px] w-[680px] bg-neutral-100 dark:bg-neutral-800" />}
          />
        ) : (
          <div className="h-[900px] w-[680px] animate-pulse bg-neutral-100 dark:bg-neutral-800" />
        )}

        <div className="pointer-events-none absolute inset-0 z-20">
          {highlights.map((annotation) => {
            const rects =
              annotation.anchor.engine === "pdf" && annotation.anchor.rects
                ? annotation.anchor.rects
                : [];

            const isSelectedNote = annotation.type === "note" && annotation._id === selectedNoteId;
            return (
              <HighlightOverlay
                key={annotation._id}
                rects={rects}
                color={annotation.color}
                className={isSelectedNote ? "ring-2 ring-emerald-400" : undefined}
                onClick={
                  annotation.type === "note"
                    ? () => {
                        const browserSelection = window.getSelection();
                        if (browserSelection && !browserSelection.isCollapsed) {
                          return;
                        }
                        onSelectNote(annotation._id);
                      }
                    : onDeleteHighlight
                      ? () => {
                          const browserSelection = window.getSelection();
                          if (browserSelection && !browserSelection.isCollapsed) {
                            return;
                          }
                          onDeleteHighlight(annotation._id);
                        }
                      : undefined
                }
              />
            );
          })}

          {rangeNotes.map((annotation) => {
            if (annotation.anchor.engine !== "pdf" || !annotation.anchor.rects?.[0]) {
              return null;
            }

            const markerRect = annotation.anchor.rects[0];
            const isSelected = selectedNoteId === annotation._id;
            return (
              <button
                type="button"
                key={`${annotation._id}-range-marker`}
                aria-label="Inline note marker"
                onClick={() => {
                  const browserSelection = window.getSelection();
                  if (browserSelection && !browserSelection.isCollapsed) {
                    return;
                  }
                  onSelectNote(annotation._id);
                }}
                className={clsx(
                  "pointer-events-auto absolute z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border shadow-md",
                  isSelected
                    ? "border-emerald-500 ring-2 ring-emerald-300"
                    : "border-white/70 dark:border-neutral-900/70",
                )}
                style={{
                  left: `${(markerRect.x + markerRect.width) * 100}%`,
                  top: `${markerRect.y * 100}%`,
                  backgroundColor: annotation.color ?? "#14b8a6",
                }}
              />
            );
          })}

          {pointNotes.map((annotation) => {
            if (annotation.anchor.engine !== "pdf" || !annotation.anchor.point) {
              return null;
            }

            const isSelected = selectedNoteId === annotation._id;
            return (
              <button
                type="button"
                key={`${annotation._id}-point`}
                aria-label="Pinned note"
                onClick={() => {
                  const browserSelection = window.getSelection();
                  if (browserSelection && !browserSelection.isCollapsed) {
                    return;
                  }
                  onSelectNote(annotation._id);
                }}
                className={clsx(
                  "pointer-events-auto absolute z-30 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border shadow-md",
                  isSelected
                    ? "border-emerald-500 ring-2 ring-emerald-300"
                    : "border-white/70 dark:border-neutral-900/70",
                )}
                style={{
                  left: `${annotation.anchor.point.x * 100}%`,
                  top: `${annotation.anchor.point.y * 100}%`,
                  backgroundColor: annotation.color ?? "#14b8a6",
                }}
              />
            );
          })}
        </div>

        <DrawingCanvas
          enabled={tool === "draw"}
          strokes={drawings}
          onStrokeComplete={(stroke) => onStrokeComplete(pageNumber, stroke)}
          className="z-30"
        />
      </div>
      <p className="mt-2 text-center text-xs text-neutral-500 dark:text-neutral-400">Page {pageNumber}</p>
    </div>
  );
}

export function PdfViewer({
  documentId,
  annotations,
  selectedNoteId,
  focusNoteId,
  tool,
  zoom,
  onZoomChange,
  onCreateAnnotation,
  onSelectNote,
  onDeleteAnnotation,
}: PdfViewerProps) {
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [selection, setSelection] = useState<SelectionPayload | null>(null);
  const [selectionColor, setSelectionColor] = useState<string>(highlightColors[0]);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef(new Map<number, HTMLDivElement>());
  const pendingScrollPageRef = useRef<number | null>(null);

  const pageBundles = useMemo(() => {
    const map = new Map<number, PageBundle>();

    for (const annotation of annotations) {
      if (annotation.anchor.engine !== "pdf") {
        continue;
      }

      const existing = map.get(annotation.anchor.page) ?? {
        highlights: [],
        drawings: [],
        pointNotes: [],
        rangeNotes: [],
      };

      if (
        (annotation.type === "highlight" || annotation.type === "note") &&
        annotation.anchor.rects?.length
      ) {
        existing.highlights.push(annotation);
      }

      if (annotation.type === "note" && annotation.anchor.rects?.length) {
        existing.rangeNotes.push(annotation);
      }

      if (annotation.type === "note" && annotation.anchor.point) {
        existing.pointNotes.push(annotation);
      }

      if (annotation.type === "drawing") {
        const strokesFromMetadata = Array.isArray(annotation.metadata?.strokes)
          ? (annotation.metadata.strokes as DrawingStroke[])
          : [];
        const strokesFromContent = Array.isArray(annotation.content.strokes)
          ? annotation.content.strokes
          : [];

        existing.drawings.push(...strokesFromMetadata, ...strokesFromContent);
      }

      map.set(annotation.anchor.page, existing);
    }

    return map;
  }, [annotations]);

  const updateCurrentPageFromViewport = useCallback(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const containerTop = container.getBoundingClientRect().top;
    let bestPage = currentPage;
    let bestDistance = Number.POSITIVE_INFINITY;

    for (const [page, element] of pageRefs.current.entries()) {
      const rect = element.getBoundingClientRect();
      const distance = Math.abs(rect.top - containerTop - 48);
      if (distance < bestDistance) {
        bestDistance = distance;
        bestPage = page;
      }
    }

    setCurrentPage(bestPage);
  }, [currentPage]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const onScroll = () => {
      updateCurrentPageFromViewport();
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    return () => container.removeEventListener("scroll", onScroll);
  }, [updateCurrentPageFromViewport]);

  useEffect(() => {
    if (tool === "draw") {
      window.getSelection()?.removeAllRanges();
    }
  }, [tool]);

  useEffect(() => {
    const pendingPage = pendingScrollPageRef.current;
    if (!pendingPage || !containerRef.current) {
      return;
    }

    const pageElement = containerRef.current.querySelector<HTMLElement>(
      `[data-pdf-page="${pendingPage}"]`,
    );

    if (!pageElement) {
      return;
    }

    pendingScrollPageRef.current = null;
    pageElement.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [numPages]);

  useEffect(() => {
    if (!focusNoteId || !containerRef.current) {
      return;
    }

    const note = annotations.find(
      (annotation) =>
        annotation._id === focusNoteId && annotation.type === "note" && annotation.anchor.engine === "pdf",
    );

    if (!note || note.anchor.engine !== "pdf") {
      return;
    }

    const pageElement = containerRef.current.querySelector<HTMLElement>(
      `[data-pdf-page="${note.anchor.page}"]`,
    );

    if (pageElement) {
      pageElement.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }, [annotations, focusNoteId]);

  const handleMouseUp = useCallback(() => {
    if (tool === "draw") {
      return;
    }

    const browserSelection = window.getSelection();
    if (!browserSelection || browserSelection.isCollapsed || browserSelection.rangeCount === 0) {
      return;
    }

    const range = browserSelection.getRangeAt(0);
    const quote = browserSelection.toString().trim();
    if (!quote) {
      setSelection(null);
      return;
    }

    const anchorNode =
      range.commonAncestorContainer.nodeType === Node.TEXT_NODE
        ? range.commonAncestorContainer.parentElement
        : (range.commonAncestorContainer as HTMLElement);

    const pageElement = anchorNode?.closest<HTMLElement>("[data-pdf-page]");
    if (!pageElement) {
      return;
    }

    const page = Number(pageElement.dataset.pdfPage);
    if (!page) {
      return;
    }

    const pageRect = pageElement.getBoundingClientRect();
    const rects = Array.from(range.getClientRects())
      .map((rect) => ({
        x: (rect.left - pageRect.left) / (pageRect.width || 1),
        y: (rect.top - pageRect.top) / (pageRect.height || 1),
        width: rect.width / (pageRect.width || 1),
        height: rect.height / (pageRect.height || 1),
      }))
      .filter((rect) => rect.width > 0 && rect.height > 0);

    if (rects.length === 0) {
      setSelection(null);
      return;
    }

    const bounds = range.getBoundingClientRect();
    setSelection({
      page,
      rects,
      quote: quote.slice(0, 2000),
      menuX: bounds.left + bounds.width / 2,
      menuY: bounds.top - 16,
    });
  }, [tool]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      if (!selection) {
        return;
      }

      const target = event.target as HTMLElement;
      if (!target.closest("[data-selection-menu]")) {
        setSelection(null);
      }
    };

    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, [selection]);

  const clearSelection = (): void => {
    setSelection(null);
    window.getSelection()?.removeAllRanges();
  };

  const createFromSelection = async (type: "highlight" | "note") => {
    if (!selection) {
      return;
    }

    await onCreateAnnotation({
      type,
      color: selectionColor,
      anchor: {
        engine: "pdf",
        page: selection.page,
        rects: selection.rects,
        quote: selection.quote,
      },
      content:
        type === "note"
          ? {
              text: selection.quote,
              richText: `<p>${selection.quote}</p>`,
            }
          : {
              text: selection.quote,
            },
      metadata: {
        quote: selection.quote,
      },
    });

    clearSelection();
  };

  const createPointNote = async (event: ReactMouseEvent<HTMLDivElement>) => {
    if (tool === "draw" || !event.altKey) {
      return;
    }

    const target = event.target as HTMLElement;
    const pageElement = target.closest<HTMLElement>("[data-pdf-page]");
    if (!pageElement) {
      return;
    }

    const page = Number(pageElement.dataset.pdfPage);
    if (!page) {
      return;
    }

    const rect = pageElement.getBoundingClientRect();
    const point = {
      x: (event.clientX - rect.left) / (rect.width || 1),
      y: (event.clientY - rect.top) / (rect.height || 1),
    };

    await onCreateAnnotation({
      type: "note",
      color: selectionColor,
      anchor: { engine: "pdf", page, point },
      content: { richText: "<p></p>" },
    });
  };

  const visibleSelection = tool === "draw" ? null : selection;

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-neutral-300/80 bg-[#fffdf9]/80 px-4 py-2 dark:border-neutral-700 dark:bg-neutral-900/80">
        <div className="flex items-center gap-2 text-xs text-neutral-600 dark:text-neutral-300">
          <span className="rounded-md border border-neutral-300 bg-white px-2 py-1 font-medium dark:border-neutral-700 dark:bg-neutral-800">
            Page {currentPage}/{numPages || "…"}
          </span>
          <button
            type="button"
            className="rounded-md border border-neutral-300 bg-white px-2 py-1 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
            onClick={() => onZoomChange(Math.max(minZoom, Number((zoom - zoomStep).toFixed(2))))}
          >
            -
          </button>
          <span className="min-w-[56px] text-center font-medium text-neutral-700 dark:text-neutral-200">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="rounded-md border border-neutral-300 bg-white px-2 py-1 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-800 dark:hover:bg-neutral-700"
            onClick={() => onZoomChange(Math.min(maxZoom, Number((zoom + zoomStep).toFixed(2))))}
          >
            +
          </button>
        </div>
        <div className="text-xs text-neutral-500 dark:text-neutral-400">
          <kbd className="rounded border border-neutral-300 bg-white px-1.5 py-0.5 dark:border-neutral-700 dark:bg-neutral-800">
            D
          </kbd>{" "}
          draw · click highlight to remove
        </div>
      </div>

      <div
        ref={containerRef}
        onMouseUp={handleMouseUp}
        onClick={(event) => void createPointNote(event)}
        className="relative min-h-0 flex-1 overflow-y-auto bg-[linear-gradient(180deg,#f8f7f3_0%,#f1ede5_100%)] dark:bg-[linear-gradient(180deg,#161921_0%,#11131a_100%)]"
      >
        <Document
          file={`/api/documents/${documentId}/file`}
          loading={<p className="p-6 text-sm text-neutral-500 dark:text-neutral-400">Loading PDF…</p>}
          onLoadSuccess={(pdf) => setNumPages(pdf.numPages)}
          onLoadError={() => setNumPages(0)}
          onItemClick={({ pageNumber }) => {
            const targetPage = Number(pageNumber);
            if (!Number.isFinite(targetPage) || targetPage <= 0) {
              return;
            }

            const pageElement = containerRef.current?.querySelector<HTMLElement>(
              `[data-pdf-page="${targetPage}"]`,
            );

            if (pageElement) {
              pageElement.scrollIntoView({ block: "center", behavior: "smooth" });
              return;
            }

            pendingScrollPageRef.current = targetPage;
          }}
        >
          {Array.from({ length: numPages }, (_, index) => {
            const pageNumber = index + 1;
            const bundle = pageBundles.get(pageNumber) ?? {
              highlights: [],
              drawings: [],
              pointNotes: [],
              rangeNotes: [],
            };

            return (
              <LazyPdfPage
                key={pageNumber}
                pageNumber={pageNumber}
                zoom={zoom}
                highlights={bundle.highlights}
                drawings={bundle.drawings}
                pointNotes={bundle.pointNotes}
                rangeNotes={bundle.rangeNotes}
                tool={tool}
                selectedNoteId={selectedNoteId}
                onStrokeComplete={async (page, stroke) => {
                  await onCreateAnnotation({
                    type: "drawing",
                    color: stroke.color,
                    anchor: { engine: "pdf", page },
                    content: { strokes: [stroke] },
                    metadata: { strokes: [stroke] },
                  });
                }}
                onSelectNote={onSelectNote}
                onDeleteHighlight={
                  onDeleteAnnotation
                    ? (annotationId) => {
                        void onDeleteAnnotation(annotationId);
                      }
                    : undefined
                }
                onTrackElement={(page, node) => {
                  if (node) {
                    pageRefs.current.set(page, node);
                  } else {
                    pageRefs.current.delete(page);
                  }
                }}
              />
            );
          })}
        </Document>
      </div>

      {visibleSelection ? (
        <div
          data-selection-menu
          className="fixed z-50 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-neutral-300 bg-white p-1 shadow-xl dark:border-neutral-700 dark:bg-neutral-900"
          style={{ left: visibleSelection.menuX, top: visibleSelection.menuY }}
        >
          <div className="mr-1 flex items-center gap-1">
            {highlightColors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={() => setSelectionColor(color)}
                className={clsx(
                  "h-4 w-4 rounded-full border",
                  selectionColor === color
                    ? "border-neutral-900 ring-1 ring-neutral-400 dark:border-white dark:ring-neutral-500"
                    : "border-white/80",
                )}
                style={{ backgroundColor: color }}
                aria-label={`Select ${color} highlight color`}
              />
            ))}
          </div>
          <button
            type="button"
            className="rounded bg-amber-100 px-2 py-1 text-xs font-semibold text-amber-900 hover:bg-amber-200"
            onClick={() => createFromSelection("highlight")}
          >
            Highlight
          </button>
          <button
            type="button"
            className="rounded bg-emerald-100 px-2 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-200"
            onClick={() => createFromSelection("note")}
          >
            Note
          </button>
        </div>
      ) : null}
    </div>
  );
}
