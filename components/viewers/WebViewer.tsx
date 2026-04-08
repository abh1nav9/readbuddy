"use client";

import {
  type MouseEvent as ReactMouseEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { DrawingCanvas } from "@/components/annotations/DrawingCanvas";
import { HighlightOverlay } from "@/components/annotations/HighlightOverlay";
import { rangeToNormalizedRects, restoreRange, serializeRange } from "@/lib/annotation/domAnchors";
import type {
  AnnotationInput,
  AnnotationRecord,
  DrawingStroke,
  PdfRect,
  ToolMode,
  WebRangeAnchor,
} from "@/lib/annotation/types";

interface WebViewerProps {
  html: string;
  annotations: AnnotationRecord[];
  selectedNoteId: string | null;
  focusNoteId: string | null;
  tool: ToolMode;
  onCreateAnnotation: (input: AnnotationInput) => Promise<AnnotationRecord | null>;
  onSelectNote: (id: string) => void;
  onDeleteAnnotation?: (id: string) => Promise<void>;
}

interface PendingSelection {
  anchor: WebRangeAnchor;
  quote: string;
  rects: PdfRect[];
  menuX: number;
  menuY: number;
}

const highlightColors = ["#f59e0b", "#14b8a6", "#ef4444", "#60a5fa", "#a78bfa"];

export function WebViewer({
  html,
  annotations,
  selectedNoteId,
  focusNoteId,
  tool,
  onCreateAnnotation,
  onSelectNote,
  onDeleteAnnotation,
}: WebViewerProps) {
  const articleRef = useRef<HTMLElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [selection, setSelection] = useState<PendingSelection | null>(null);
  const [selectionColor, setSelectionColor] = useState<string>(highlightColors[0]);
  const [highlightRects, setHighlightRects] = useState<Record<string, PdfRect[]>>({});

  const drawings = useMemo(() => {
    const strokes: DrawingStroke[] = [];
    for (const annotation of annotations) {
      if (annotation.type !== "drawing" || annotation.anchor.engine !== "web") {
        continue;
      }

      const metadataStrokes = Array.isArray(annotation.metadata?.strokes)
        ? (annotation.metadata.strokes as DrawingStroke[])
        : [];
      const contentStrokes = Array.isArray(annotation.content.strokes)
        ? annotation.content.strokes
        : [];

      strokes.push(...metadataStrokes, ...contentStrokes);
    }
    return strokes;
  }, [annotations]);

  const rangeAnchored = useMemo(
    () =>
      annotations.filter(
        (annotation) =>
          annotation.anchor.engine === "web" &&
          annotation.anchor.mode === "range" &&
          (annotation.type === "highlight" || annotation.type === "note"),
      ),
    [annotations],
  );

  const pointAnchoredNotes = useMemo(
    () =>
      annotations.filter(
        (annotation) =>
          annotation.type === "note" &&
          annotation.anchor.engine === "web" &&
          annotation.anchor.mode === "point",
      ),
    [annotations],
  );

  const recomputeRects = useCallback(() => {
    const root = articleRef.current;
    if (!root) {
      return;
    }

    const next: Record<string, PdfRect[]> = {};
    for (const annotation of rangeAnchored) {
      const range = restoreRange(root, annotation.anchor as WebRangeAnchor);
      if (!range) {
        continue;
      }
      next[annotation._id] = rangeToNormalizedRects(range, root);
    }

    setHighlightRects(next);
  }, [rangeAnchored]);

  useEffect(() => {
    const root = articleRef.current;
    if (!root) {
      return;
    }

    const frame = window.requestAnimationFrame(() => recomputeRects());
    const observer = new ResizeObserver(() => recomputeRects());
    observer.observe(root);

    return () => {
      window.cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [recomputeRects, html]);

  useEffect(() => {
    if (tool === "draw") {
      window.getSelection()?.removeAllRanges();
    }
  }, [tool]);

  useEffect(() => {
    const root = articleRef.current;
    if (!focusNoteId || !root) {
      return;
    }

    const note = annotations.find(
      (annotation) =>
        annotation._id === focusNoteId && annotation.type === "note" && annotation.anchor.engine === "web",
    );

    if (!note || note.anchor.engine !== "web") {
      return;
    }

    if (note.anchor.mode === "range") {
      const range = restoreRange(root, note.anchor);
      range?.startContainer.parentElement?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const scroller = scrollRef.current;
    if (!scroller) {
      return;
    }

    const targetTop = root.offsetTop + note.anchor.y * root.clientHeight - scroller.clientHeight * 0.3;
    scroller.scrollTo({
      top: Math.max(0, targetTop),
      behavior: "smooth",
    });
  }, [annotations, focusNoteId]);

  const handleMouseUp = useCallback(() => {
    if (tool === "draw") {
      return;
    }

    const root = articleRef.current;
    if (!root) {
      return;
    }

    const browserSelection = window.getSelection();
    if (!browserSelection || browserSelection.isCollapsed || browserSelection.rangeCount === 0) {
      return;
    }

    const range = browserSelection.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) {
      return;
    }

    const quote = browserSelection.toString().trim();
    if (!quote) {
      return;
    }

    const anchor = serializeRange(root, range);
    if (!anchor) {
      return;
    }

    const rects = rangeToNormalizedRects(range, root);
    const bounds = range.getBoundingClientRect();

    setSelection({
      anchor,
      quote: quote.slice(0, 2000),
      rects,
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

  const clearSelection = () => {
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
      anchor: selection.anchor,
      content:
        type === "note"
          ? { text: selection.quote, richText: `<p>${selection.quote}</p>` }
          : { text: selection.quote },
      metadata: {
        quote: selection.quote,
      },
    });

    clearSelection();
    recomputeRects();
  };

  const createPointNote = async (event: ReactMouseEvent<HTMLElement>) => {
    if (tool === "draw" || !event.altKey) {
      return;
    }

    const root = articleRef.current;
    if (!root) {
      return;
    }

    const rect = root.getBoundingClientRect();
    const x = (event.clientX - rect.left) / (rect.width || 1);
    const y = (event.clientY - rect.top) / (rect.height || 1);

    await onCreateAnnotation({
      type: "note",
      color: selectionColor,
      anchor: {
        engine: "web",
        mode: "point",
        x,
        y,
      },
      content: { richText: "<p></p>" },
    });
  };

  const visibleSelection = tool === "draw" ? null : selection;

  return (
    <div className="relative flex h-full min-w-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-center justify-end border-b border-neutral-300/80 bg-[#fffdf9]/80 px-4 py-2 text-xs text-neutral-500 dark:border-neutral-700 dark:bg-neutral-900/80 dark:text-neutral-400">
        <kbd className="mr-2 rounded border border-neutral-300 bg-white px-1.5 py-0.5 dark:border-neutral-700 dark:bg-neutral-800">
          D
        </kbd>
        Draw mode · click highlight to remove
      </div>

      <div
        ref={scrollRef}
        className="min-h-0 flex-1 overflow-y-auto bg-[linear-gradient(180deg,#f8f7f3_0%,#f1ede5_100%)] dark:bg-[linear-gradient(180deg,#161921_0%,#11131a_100%)]"
      >
        <div className="relative mx-auto my-6 w-full max-w-4xl px-4">
          <article
            ref={articleRef}
            onMouseUp={handleMouseUp}
            onClick={(event) => void createPointNote(event)}
            className="reader-content relative rounded-2xl border border-neutral-300 bg-white px-12 py-10 shadow-sm dark:border-neutral-700 dark:bg-neutral-900"
            dangerouslySetInnerHTML={{ __html: html }}
          />

          <div className="pointer-events-none absolute inset-x-4 inset-y-0">
            {rangeAnchored.map((annotation) => (
              <HighlightOverlay
                key={annotation._id}
                rects={highlightRects[annotation._id] ?? []}
                color={annotation.color}
                className={
                  annotation.type === "note" && annotation._id === selectedNoteId
                    ? "ring-2 ring-emerald-300"
                    : undefined
                }
                onClick={
                  annotation.type === "note"
                    ? () => {
                        const browserSelection = window.getSelection();
                        if (browserSelection && !browserSelection.isCollapsed) {
                          return;
                        }
                        onSelectNote(annotation._id);
                      }
                    : onDeleteAnnotation
                      ? () => {
                          const browserSelection = window.getSelection();
                          if (browserSelection && !browserSelection.isCollapsed) {
                            return;
                          }
                          void onDeleteAnnotation(annotation._id);
                        }
                      : undefined
                }
              />
            ))}

            {rangeAnchored.map((annotation) => {
              if (annotation.type !== "note") {
                return null;
              }

              const markerRect = highlightRects[annotation._id]?.[0];
              if (!markerRect) {
                return null;
              }

              const isSelected = selectedNoteId === annotation._id;
              return (
                <button
                  key={`${annotation._id}-range-marker`}
                  type="button"
                  onClick={() => {
                    const browserSelection = window.getSelection();
                    if (browserSelection && !browserSelection.isCollapsed) {
                      return;
                    }
                    onSelectNote(annotation._id);
                  }}
                  className={`pointer-events-auto absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border shadow-md ${
                    isSelected
                      ? "border-emerald-500 ring-2 ring-emerald-300"
                      : "border-white/70 dark:border-neutral-900/70"
                  }`}
                  style={{
                    left: `${(markerRect.x + markerRect.width) * 100}%`,
                    top: `${markerRect.y * 100}%`,
                    backgroundColor: annotation.color ?? "#14b8a6",
                  }}
                  aria-label="Inline note marker"
                />
              );
            })}

            {pointAnchoredNotes.map((annotation) => {
              if (annotation.anchor.engine !== "web" || annotation.anchor.mode !== "point") {
                return null;
              }

              const isSelected = selectedNoteId === annotation._id;
              return (
                <button
                  key={`${annotation._id}-point`}
                  type="button"
                  onClick={() => {
                    const browserSelection = window.getSelection();
                    if (browserSelection && !browserSelection.isCollapsed) {
                      return;
                    }
                    onSelectNote(annotation._id);
                  }}
                  className={`pointer-events-auto absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border shadow-md ${
                    isSelected
                      ? "border-emerald-500 ring-2 ring-emerald-300"
                      : "border-white/70 dark:border-neutral-900/70"
                  }`}
                  style={{
                    left: `${annotation.anchor.x * 100}%`,
                    top: `${annotation.anchor.y * 100}%`,
                    backgroundColor: annotation.color ?? "#14b8a6",
                  }}
                  aria-label="Pinned note"
                />
              );
            })}
          </div>

          <DrawingCanvas
            enabled={tool === "draw"}
            strokes={drawings}
            onStrokeComplete={async (stroke) => {
              await onCreateAnnotation({
                type: "drawing",
                color: stroke.color,
                anchor: {
                  engine: "web",
                  mode: "point",
                  x: stroke.points[0]?.x ?? 0.5,
                  y: stroke.points[0]?.y ?? 0.5,
                },
                content: { strokes: [stroke] },
                metadata: { strokes: [stroke] },
              });
            }}
            className="z-30 inset-x-4 inset-y-0"
          />
        </div>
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
                className={`h-4 w-4 rounded-full border ${
                  selectionColor === color
                    ? "border-neutral-900 ring-1 ring-neutral-400 dark:border-white dark:ring-neutral-500"
                    : "border-white/80"
                }`}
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
