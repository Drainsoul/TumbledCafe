"use client";

import { useId, useState, type ComponentProps, type ReactNode } from "react";
import { CircleAlert, Eye, EyeOff } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type TextFieldProps = Omit<ComponentProps<"input">, "id" | "name"> & {
  /** A readable base for the element ids; a per-instance suffix keeps them unique when Next keeps an earlier page mounted. */
  id: string;
  name: string;
  label: string;
  /** Shown above the input so autofill popovers and mobile keyboards don't cover it. */
  hint?: ReactNode;
  /** Shown after interaction when the browser's own validation fails (:user-invalid). */
  errorText: string;
  /** An error from the server for this field, shown immediately. */
  serverError?: string;
  /** Adds a show/hide toggle to a password field. */
  revealable?: boolean;
  /** Shows an asterisk after the label of a required field (explain it once above the form). */
  markRequired?: boolean;
};

export function TextField({
  id: baseId,
  name,
  label,
  hint,
  errorText,
  serverError,
  revealable,
  markRequired,
  type = "text",
  ...inputProps
}: TextFieldProps) {
  const [revealed, setRevealed] = useState(false);
  const id = `${baseId}${useId()}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const serverErrorId = serverError ? `${id}-server-error` : undefined;
  const describedBy = [hintId, serverErrorId].filter(Boolean).join(" ") || undefined;

  const input = (
    <Input
      id={id}
      name={name}
      type={revealable && revealed ? "text" : type}
      aria-describedby={describedBy}
      aria-invalid={serverError ? true : undefined}
      data-error={`${id}-error`}
      className={revealable ? "pr-14" : undefined}
      {...inputProps}
    />
  );

  return (
    <div className="field flex flex-col gap-1.5">
      <Label htmlFor={id} className="text-sm font-bold">
        {label}
        {markRequired && inputProps.required && (
          <span aria-hidden="true" className="text-destructive">
            *
          </span>
        )}
      </Label>
      {hint && (
        <p id={hintId} className="field-rules text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {revealable ? (
        <div className="relative">
          {input}
          <button
            type="button"
            aria-pressed={revealed}
            aria-label="Show password"
            onClick={() => setRevealed((v) => !v)}
            className="absolute top-0 right-0 flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors hover:text-foreground"
          >
            {revealed ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
          </button>
        </div>
      ) : (
        input
      )}
      <p id={`${id}-error`} className="field-error items-start gap-1.5 text-sm font-semibold text-destructive">
        <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
        <span>{errorText}</span>
      </p>
      {serverError && (
        <p id={serverErrorId} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
          <span>{serverError}</span>
        </p>
      )}
    </div>
  );
}
