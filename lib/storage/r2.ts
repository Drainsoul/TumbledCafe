import "server-only";
import { PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { ImageStorage } from "./storage";

/** Cloudflare R2 through its S3-compatible API. The browser uploads straight to R2 with a presigned PUT. */
export function createR2Storage(env: {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}): ImageStorage {
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${env.accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: env.accessKeyId, secretAccessKey: env.secretAccessKey },
  });
  return {
    async createUpload(key, contentType, size) {
      const command = new PutObjectCommand({ Bucket: env.bucket, Key: key, ContentType: contentType, ContentLength: size });
      // The presigner leaves Content-Type unsigned by default; signing it (with the length, which is
      // signed already) means R2 refuses an upload of any other type or size with this URL.
      const url = await getSignedUrl(client, command, { expiresIn: 300, signableHeaders: new Set(["content-type"]) });
      return { url, headers: { "Content-Type": contentType } };
    },
  };
}
