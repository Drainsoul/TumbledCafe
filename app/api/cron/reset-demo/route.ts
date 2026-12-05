import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { NextResponse, type NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import { resetDemoStore } from "@/lib/services/demo-reset";

function authorized(header: string | null, secret: string): boolean {
  if (!header || !header.startsWith("Bearer ")) return false;
  const supplied = Buffer.from(header.slice("Bearer ".length));
  const expected = Buffer.from(secret);
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/**
 * Daily demo reset endpoint triggered by Vercel Cron (`0 20 * * *` = 4:00 AM Asia/Manila).
 * Protected by CRON_SECRET; preserves the 6 DEMO_ACCOUNTS and wipes all visitor changes.
 */
export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const demoPassword = process.env.SEED_DEMO_PASSWORD;
  if (!cronSecret || !demoPassword) {
    return NextResponse.json({ error: "Demo reset is not configured." }, { status: 503 });
  }
  if (!authorized(request.headers.get("authorization"), cronSecret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const summary = await resetDemoStore(getDb(), demoPassword);
  revalidateTag("menu", "max");
  revalidateTag("store-settings", "max");
  return NextResponse.json({ ok: true, summary });
}
