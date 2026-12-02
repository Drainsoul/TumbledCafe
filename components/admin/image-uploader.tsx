"use client";

import { useId, useRef, useState } from "react";
import Image from "next/image";
import { CircleAlert, ImageIcon, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { requestImageUpload } from "@/app/(site)/admin/products/upload-action";
import { ACCEPTED_IMAGE_TYPES, imageUrl, validateImageUpload } from "@/lib/storage/images";

/**
 * Uploads a product photo straight from the browser to storage (R2, or the local dev folder),
 * then reports the stored key. The key is submitted with the product form in a hidden field.
 */
export function ImageUploader({
  value,
  onChange,
  productName,
  serverError,
}: {
  value: string | null;
  onChange: (key: string | null) => void;
  productName: string;
  serverError?: string;
}) {
  const inputId = useId();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<"idle" | "uploading">("idle");
  const [error, setError] = useState<string>();
  const src = imageUrl(value);
  const shownError = error ?? serverError;

  async function upload(file: File) {
    setError(undefined);
    const check = validateImageUpload({ contentType: file.type, size: file.size });
    if (!check.ok) {
      setError(check.error);
      return;
    }
    setStatus("uploading");
    try {
      const ticket = await requestImageUpload({ contentType: file.type, size: file.size });
      if (!ticket.ok) {
        setError(ticket.error);
        return;
      }
      const response = await fetch(ticket.uploadUrl, { method: "PUT", headers: ticket.headers, body: file });
      if (!response.ok) {
        setError("The photo didn't upload. Check your connection and try again.");
        return;
      }
      onChange(ticket.key);
    } catch {
      setError("The photo didn't upload. Check your connection and try again.");
    } finally {
      setStatus("idle");
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold">Photo</span>
      <p id={hintId} className="text-sm text-muted-foreground">
        JPG, PNG, WebP or AVIF, up to 5 MB. A square or 4:3 photo looks best.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <div className="relative aspect-[4/3] w-40 overflow-hidden rounded-md bg-muted">
          {src ? (
            <Image src={src} alt={productName ? `Photo of ${productName}` : "Product photo"} fill sizes="160px" className="object-cover" />
          ) : (
            <span className="flex size-full items-center justify-center text-muted-foreground" aria-hidden="true">
              <ImageIcon className="size-7" />
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileRef}
            id={inputId}
            type="file"
            accept={ACCEPTED_IMAGE_TYPES}
            hidden
            tabIndex={-1}
            disabled={status === "uploading"}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void upload(file);
            }}
          />
          <Button
            type="button"
            variant="outline"
            id={`${inputId}-button`}
            aria-describedby={[hintId, shownError ? errorId : ""].filter(Boolean).join(" ")}
            aria-invalid={shownError ? true : undefined}
            disabled={status === "uploading"}
            onClick={() => fileRef.current?.click()}
          >
            <Upload aria-hidden="true" />
            {status === "uploading" ? "Uploading…" : src ? "Replace photo" : "Upload photo"}
          </Button>
          {src && (
            <Button type="button" variant="ghost" onClick={() => onChange(null)} disabled={status === "uploading"}>
              <X aria-hidden="true" />
              Remove photo
            </Button>
          )}
        </div>
      </div>
      <p role="status" className="visually-hidden">
        {status === "uploading" ? "Uploading photo" : ""}
      </p>
      {shownError && (
        <p id={errorId} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
          <span>{shownError}</span>
        </p>
      )}
    </div>
  );
}
