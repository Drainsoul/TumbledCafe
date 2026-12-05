import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { PrintButton } from "@/components/admin/print-button";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireRolePage } from "@/lib/auth/guards";
import { MANAGEMENT_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listTables } from "@/lib/services/tables";
import { STORE } from "@/lib/store";
import { qrSvg, tableUrl } from "@/lib/tables/qr";

export const metadata: Metadata = { title: "Print QR codes" };

export default function PrintPage({ searchParams }: PageProps<"/admin/tables/print">) {
  return (
    <PageShell title="Print QR codes" description="Print, cut out and put one on each table.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Cards searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

/** The site's origin for the QR links: AUTH_URL when set (deployed), else this request's host. */
async function siteOrigin(): Promise<string> {
  if (process.env.AUTH_URL) return process.env.AUTH_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function Cards({ searchParams }: { searchParams: PageProps<"/admin/tables/print">["searchParams"] }) {
  await requireRolePage(MANAGEMENT_ROLES, "/admin/tables/print");
  const { table } = await searchParams;
  const only = typeof table === "string" ? table : null;
  const tables = (await listTables(getDb())).filter((t) => t.isActive && (!only || t.id === only));
  const origin = await siteOrigin();
  const cards = await Promise.all(tables.map(async (t) => ({ id: t.id, number: t.number, svg: await qrSvg(tableUrl(origin, t.qrToken)) })));

  if (cards.length === 0) {
    return (
      <p>
        No active tables to print. <Link href="/admin/tables">Back to tables</Link>
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <PrintButton />
        <Link href="/admin/tables" className="font-bold">
          Back to tables
        </Link>
      </div>
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-4 print:grid-cols-2 print:gap-6">
        {cards.map((c) => (
          <li
            key={c.id}
            className="flex break-inside-avoid flex-col items-center gap-3 rounded-lg border border-border bg-card p-6 text-center shadow-card print:border-black print:shadow-none"
          >
            <p className="font-heading text-4xl">Table {c.number}</p>
            {/* The SVG comes from our own QR library, never from user input. */}
            <div role="img" aria-label={`QR code for Table ${c.number}`} className="w-full max-w-56 [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: c.svg }} />
            <p className="text-lg font-bold">Scan to order</p>
            <p className="text-sm text-muted-foreground print:text-black">{STORE.name}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
