"use client";

import { useEffect, useRef } from "react";
import { CircleAlert } from "lucide-react";

/** A form-level error from the server. Takes focus when it appears so screen readers read it. */
export function FormAlert({ message, version }: { message?: string; version: unknown }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) ref.current?.focus();
  }, [message, version]);
  if (!message) return null;
  return (
    <div
      ref={ref}
      tabIndex={-1}
      className="flex items-start gap-2 rounded-md bg-destructive-soft px-4 py-3 text-sm font-semibold text-destructive outline-none focus-visible:ring-2 focus-visible:ring-destructive"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
      <span>{message}</span>
    </div>
  );
}
