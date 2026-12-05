/** Image rules shared by the browser uploader and the server. No server-only imports here. */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
} as const;

export type ImageExt = (typeof TYPES)[keyof typeof TYPES];
export const ACCEPTED_IMAGE_TYPES = Object.keys(TYPES).join(",");

export function validateImageUpload(input: {
  contentType: string;
  size: number;
}): { ok: true; ext: ImageExt } | { ok: false; error: string } {
  const ext = TYPES[input.contentType as keyof typeof TYPES];
  if (!ext) return { ok: false, error: "Use a JPG, PNG, WebP or AVIF image." };
  if (!Number.isFinite(input.size) || input.size <= 0) return { ok: false, error: "That file is empty." };
  if (input.size > MAX_IMAGE_BYTES) return { ok: false, error: "Images must be 5 MB or smaller." };
  return { ok: true, ext };
}

/** A fresh object key for a product photo, e.g. products/<uuid>.webp */
export function newImageKey(ext: ImageExt): string {
  return `products/${crypto.randomUUID()}.${ext}`;
}

/** Where the browser loads a stored photo from: an external HTTPS URL, the R2 public URL, or the dev upload route locally. */
export function imageUrl(key: string | null): string | null {
  if (!key) return null;
  if (key.startsWith("https://")) return key;
  const base = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.replace(/\/+$/, "");
  return base ? `${base}/${key}` : `/api/dev-uploads/${key}`;
}
