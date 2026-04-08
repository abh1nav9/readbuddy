"use client";

import clsx from "clsx";

import type { PdfRect } from "@/lib/annotation/types";

interface HighlightOverlayProps {
  rects: PdfRect[];
  color?: string;
  className?: string;
  onClick?: () => void;
}

const withAlpha = (color: string | undefined, alphaHex: string): string => {
  if (!color) {
    return `#f59e0b${alphaHex}`;
  }

  if (/^#[0-9a-f]{6}$/i.test(color)) {
    return `${color}${alphaHex}`;
  }

  return color;
};

export function HighlightOverlay({ rects, color, className, onClick }: HighlightOverlayProps) {
  return (
    <>
      {rects.map((rect, index) => (
        <button
          type="button"
          key={`${index}-${rect.x}-${rect.y}`}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onClick?.();
          }}
          className={clsx(
            "absolute rounded-sm bg-amber-300/45 ring-1 ring-amber-200/60",
            onClick ? "pointer-events-auto cursor-pointer" : "pointer-events-none",
            className,
          )}
          style={{
            left: `${rect.x * 100}%`,
            top: `${rect.y * 100}%`,
            width: `${rect.width * 100}%`,
            height: `${rect.height * 100}%`,
            backgroundColor: withAlpha(color, "66"),
            borderColor: withAlpha(color, "99"),
          }}
          aria-label="Highlight"
        />
      ))}
    </>
  );
}
