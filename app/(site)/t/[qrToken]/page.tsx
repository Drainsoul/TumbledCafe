import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { QrCode } from "lucide-react";
import { StartTableSession } from "@/components/checkout/start-table-session";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { buttonVariants } from "@/components/ui/button";
import { getDb } from "@/lib/db";
import { findActiveTableByToken } from "@/lib/services/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Order from your table", robots: { index: false } };

/** Where a table's QR code points: /t/<qrToken>. Remembers the table on this device, then opens the menu. */
export default function TableEntryPage({ params }: PageProps<"/t/[qrToken]">) {
  return (
    <Suspense fallback={<PageShell title="Finding your table…"><CardSkeleton height={160} /></PageShell>}>
      <TableEntry params={params} />
    </Suspense>
  );
}

async function TableEntry({ params }: { params: PageProps<"/t/[qrToken]">["params"] }) {
  // Table codes are looked up per request (a table can be switched off at any time).
  await connection();
  const { qrToken } = await params;
  const table = await findActiveTableByToken(getDb(), qrToken);
  if (!table) {
    return (
      <PageShell title="Order from your table">
        <section className="flex max-w-xl flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
          <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
            <QrCode className="size-6" aria-hidden="true" />
          </span>
          <p className="text-lg font-bold">This table code isn&apos;t active</p>
          <p className="text-sm text-muted-foreground">Ask a staff member for help, or browse the menu and order at the counter.</p>
          <Link href="/" className={cn(buttonVariants(), "mt-2 no-underline")}>
            Browse the menu
          </Link>
        </section>
      </PageShell>
    );
  }
  return (
    <PageShell title={`Table ${table.number}`}>
      <StartTableSession token={table.qrToken} tableNumber={table.number} />
    </PageShell>
  );
}
