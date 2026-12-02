import { describe, expect, it } from "vitest";
import { createR2Storage } from "@/lib/storage/r2";

describe("R2 presigned uploads", () => {
  it("bind the content type and length into the signature", async () => {
    const storage = createR2Storage({ accountId: "acct", accessKeyId: "AKIDEXAMPLE", secretAccessKey: "secret", bucket: "photos" });
    const { url, headers } = await storage.createUpload("products/6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11.png", "image/png", 2048);
    const signed = (new URL(url).searchParams.get("X-Amz-SignedHeaders") ?? "").split(";");
    expect(signed).toContain("content-type");
    expect(signed).toContain("content-length");
    expect(headers["Content-Type"]).toBe("image/png");
  });
});
