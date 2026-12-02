import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { DEV_UPLOAD_DIR, verifyDevUploadToken } from "@/lib/storage/dev-local";
import { validateImageUpload } from "@/lib/storage/images";
import { isDevLocalStorage } from "@/lib/storage/storage";
import { IMAGE_KEY_PATTERN } from "@/lib/validation/catalog";

/** Development-only stand-in for R2: stores product photos in .uploads/. Off in production or once R2 is set. */

const CONTENT_TYPES: Record<string, string> = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif" };
const notFound = () => new Response("Not found", { status: 404 });

async function resolveKey(context: RouteContext<"/api/dev-uploads/[...key]">) {
  const key = (await context.params).key.join("/");
  return IMAGE_KEY_PATTERN.test(key) ? key : null;
}

export async function PUT(request: Request, context: RouteContext<"/api/dev-uploads/[...key]">) {
  if (!isDevLocalStorage()) return notFound();
  const key = await resolveKey(context);
  if (!key) return notFound();

  const url = new URL(request.url);
  const contentType = request.headers.get("content-type") ?? "";
  const body = Buffer.from(await request.arrayBuffer());
  const size = Number(url.searchParams.get("size"));
  const valid = verifyDevUploadToken({
    key,
    contentType,
    size,
    expires: Number(url.searchParams.get("expires")),
    token: url.searchParams.get("token") ?? "",
  });
  if (!valid || body.length !== size) return new Response("Upload link expired or invalid.", { status: 403 });
  const check = validateImageUpload({ contentType, size: body.length });
  if (!check.ok) return new Response(check.error, { status: 400 });

  const file = path.join(DEV_UPLOAD_DIR, key);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, body);
  return new Response(null, { status: 200 });
}

export async function GET(_request: Request, context: RouteContext<"/api/dev-uploads/[...key]">) {
  if (!isDevLocalStorage()) return notFound();
  const key = await resolveKey(context);
  if (!key) return notFound();
  try {
    const data = await readFile(path.join(DEV_UPLOAD_DIR, key));
    return new Response(data, {
      headers: { "Content-Type": CONTENT_TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream", "Cache-Control": "public, max-age=3600" },
    });
  } catch {
    return notFound();
  }
}
