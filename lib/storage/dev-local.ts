import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import path from "node:path";
import type { ImageStorage } from "./storage";

/** Local folder for photos uploaded in development when R2 isn't configured. Git-ignored. */
export const DEV_UPLOAD_DIR = path.join(process.cwd(), ".uploads");
const TOKEN_TTL_MS = 5 * 60 * 1000;

function secret() {
  const value = process.env.AUTH_SECRET;
  if (!value) throw new Error("AUTH_SECRET is not set.");
  return value;
}

function sign(key: string, contentType: string, size: number, expires: number) {
  return createHmac("sha256", secret()).update(`${key}|${contentType}|${size}|${expires}`).digest("base64url");
}

/** Check a dev upload URL's token. Mirrors what R2 enforces with a presigned URL. */
export function verifyDevUploadToken(params: {
  key: string;
  contentType: string;
  size: number;
  expires: number;
  token: string;
}): boolean {
  if (!Number.isFinite(params.expires) || params.expires < Date.now()) return false;
  const expected = Buffer.from(sign(params.key, params.contentType, params.size, params.expires));
  const given = Buffer.from(params.token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function createDevLocalStorage(): ImageStorage {
  return {
    async createUpload(key, contentType, size) {
      const expires = Date.now() + TOKEN_TTL_MS;
      const token = sign(key, contentType, size, expires);
      const query = new URLSearchParams({ size: String(size), expires: String(expires), token });
      return { url: `/api/dev-uploads/${key}?${query}`, headers: { "Content-Type": contentType } };
    },
  };
}
