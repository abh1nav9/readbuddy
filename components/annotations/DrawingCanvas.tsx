"use client";

import clsx from "clsx";
import { useCallback, useEffect, useMemo, useRef } from "react";

import type { DrawingPoint, DrawingStroke } from "@/lib/annotation/types";

interface DrawingCanvasProps {
  enabled: boolean;
  strokes: DrawingStroke[];
  onStrokeComplete: (stroke: DrawingStroke) => void;
  strokeColor?: string;
  strokeWidth?: number;
  className?: string;
}

const toPixel = (point: DrawingPoint, width: number, height: number): DrawingPoint => ({
  x: point.x * width,
  y: point.y * height,
});

const drawStroke = (
  ctx: CanvasRenderingContext2D,
  stroke: DrawingStroke,
  width: number,
  height: number,
): void => {
  if (stroke.points.length < 2) {
    return;
  }

  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.strokeStyle = stroke.color;
  ctx.lineWidth = stroke.width;
  ctx.beginPath();

  const first = toPixel(stroke.points[0], width, height);
  ctx.moveTo(first.x, first.y);

  for (let index = 1; index < stroke.points.length; index += 1) {
    const point = toPixel(stroke.points[index], width, height);
    ctx.lineTo(point.x, point.y);
  }

  ctx.stroke();
};

const getRelativePoint = (event: PointerEvent, element: HTMLElement): DrawingPoint => {
  const rect = element.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) / (rect.width || 1),
    y: (event.clientY - rect.top) / (rect.height || 1),
  };
};

export function DrawingCanvas({
  enabled,
  strokes,
  onStrokeComplete,
  strokeColor = "#f59e0b",
  strokeWidth = 2.4,
  className,
}: DrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const activeStrokeRef = useRef<DrawingStroke | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    const { width, height, dpr } = sizeRef.current;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    for (const stroke of strokes) {
      drawStroke(ctx, stroke, width, height);
    }

    if (activeStrokeRef.current) {
      drawStroke(ctx, activeStrokeRef.current, width, height);
    }
  }, [strokes]);

  const resizeCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) {
      return;
    }

    const rect = canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    sizeRef.current = { width, height, dpr };
    redraw();
  }, [redraw]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    resizeCanvas();
    const observer = new ResizeObserver(() => resizeCanvas());
    observer.observe(canvas.parentElement ?? canvas);

    return () => {
      observer.disconnect();
    };
  }, [resizeCanvas]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  const classes = useMemo(
    () =>
      clsx(
        "absolute inset-0 h-full w-full",
        enabled ? "pointer-events-auto cursor-crosshair" : "pointer-events-none",
        className,
      ),
    [enabled, className],
  );

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const onPointerDown = (event: PointerEvent): void => {
      if (!enabled || event.button !== 0) {
        return;
      }

      event.preventDefault();
      const point = getRelativePoint(event, canvas);
      activeStrokeRef.current = {
        id: crypto.randomUUID(),
        color: strokeColor,
        width: strokeWidth,
        points: [point],
      };

      canvas.setPointerCapture(event.pointerId);
      redraw();
    };

    const onPointerMove = (event: PointerEvent): void => {
      if (!enabled || !activeStrokeRef.current) {
        return;
      }

      activeStrokeRef.current.points.push(getRelativePoint(event, canvas));
      redraw();
    };

    const finishStroke = (event: PointerEvent): void => {
      if (!enabled || !activeStrokeRef.current) {
        return;
      }

      canvas.releasePointerCapture(event.pointerId);
      const completed = activeStrokeRef.current;
      activeStrokeRef.current = null;
      if (completed.points.length > 1) {
        onStrokeComplete(completed);
      }
      redraw();
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", finishStroke);
    canvas.addEventListener("pointercancel", finishStroke);

    return () => {
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", finishStroke);
      canvas.removeEventListener("pointercancel", finishStroke);
    };
  }, [enabled, onStrokeComplete, redraw, strokeColor, strokeWidth]);

  return <canvas ref={canvasRef} className={classes} />;
}
