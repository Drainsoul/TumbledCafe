import "server-only";
import { createDevLocalStorage } from "./dev-local";
import { createR2Storage } from "./r2";

export type ImageStorage = {
  /** A URL (and headers) the browser can PUT the file to. */
  createUpload(key: string, contentType: string, size: number): Promise<{ url: string; headers: Record<string, string> }>;
};

export function isR2Configured(): boolean {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, NEXT_PUBLIC_R2_PUBLIC_URL } = process.env;
  return Boolean(R2_ACCOUNT_ID && R2_ACCESS_KEY_ID && R2_SECRET_ACCESS_KEY && R2_BUCKET && NEXT_PUBLIC_R2_PUBLIC_URL);
}

/** True when photos go to the local .uploads folder (development without R2 keys). */
export function isDevLocalStorage(): boolean {
  return !isR2Configured() && process.env.NODE_ENV !== "production";
}

/** R2 when configured, a local folder in development, otherwise null (uploads switched off). */
export function getImageStorage(): ImageStorage | null {
  if (isR2Configured()) {
    return createR2Storage({
      accountId: process.env.R2_ACCOUNT_ID!,
      accessKeyId: process.env.R2_ACCESS_KEY_ID!,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      bucket: process.env.R2_BUCKET!,
    });
  }
  return isDevLocalStorage() ? createDevLocalStorage() : null;
}
