"use client";

import { forwardRef, type TextareaHTMLAttributes } from "react";

interface AutoGrowTextareaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "value" | "rows"> {
  value: string;
  /** Tailwind max-height class that caps growth; the textarea scrolls past it. */
  maxHeightClass?: string;
}

/**
 * Textarea that grows with its content without any JS resizing. A hidden mirror
 * of the text sits in the same grid cell and sizes the cell; the textarea fills it.
 */
export const AutoGrowTextarea = forwardRef<HTMLTextAreaElement, AutoGrowTextareaProps>(
  function AutoGrowTextarea({ value, maxHeightClass = "max-h-[200px]", className = "", ...rest }, ref) {
    return (
      <div className="grid min-w-0">
        <div
          aria-hidden="true"
          className={`col-start-1 row-start-1 invisible overflow-hidden whitespace-pre-wrap break-words ${maxHeightClass} ${className}`}
        >
          {value + " "}
        </div>
        <textarea
          ref={ref}
          rows={1}
          value={value}
          className={`col-start-1 row-start-1 h-full w-full resize-none overflow-y-auto ${className}`}
          {...rest}
        />
      </div>
    );
  },
);
