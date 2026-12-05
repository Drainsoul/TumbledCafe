"use client";

import { useId, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LoaderCircle, Plus, Printer, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { addTableAction, rotateTableTokenAction, setTableActiveAction } from "@/app/(site)/admin/tables/actions";
import { Button, buttonVariants } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import type { ActionResult } from "@/lib/admin/form-state";
import { cn } from "@/lib/utils";

type Row = { id: string; number: number; isActive: boolean; tokenEnd: string };

/** The table list: add, print, rotate a QR code, deactivate or reactivate. */
export function TablesManager({ tables }: { tables: Row[] }) {
  const router = useRouter();
  const uid = useId();
  const [busy, setBusy] = useState<string | null>(null);
  const [rotating, setRotating] = useState<Row | null>(null);
  const [, startTransition] = useTransition();

  async function run(key: string, action: () => Promise<ActionResult>, done: string) {
    setBusy(key);
    let result: ActionResult;
    try {
      result = await action();
    } catch {
      result = { ok: false, message: "Couldn't reach the server. Check the connection and try again." };
    }
    setBusy(null);
    if (result.ok) {
      toast.success(done);
      startTransition(() => router.refresh());
    } else {
      toast.error(result.message);
    }
  }

  const active = tables.filter((t) => t.isActive);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        <Button size="lg" disabled={busy === "add"} aria-busy={busy === "add"} onClick={() => run("add", addTableAction, "Table added.")}>
          {busy === "add" ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <Plus aria-hidden="true" />}
          Add table
        </Button>
        {active.length > 0 && (
          <Link href="/admin/tables/print" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "no-underline")}>
            <Printer aria-hidden="true" />
            Print all active
          </Link>
        )}
      </div>

      <ul className="grid gap-3 sm:grid-cols-[repeat(auto-fill,minmax(280px,1fr))]">
        {tables.map((t) => {
          const headingId = `${uid}-table-${t.id}`;
          return (
            <li key={t.id}>
              <article aria-labelledby={headingId} className={cn("flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card", !t.isActive && "bg-muted")}>
                <header className="flex items-center gap-2">
                  <h2 id={headingId} className="text-xl font-extrabold">
                    Table {t.number}
                  </h2>
                  <span
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-sm font-bold",
                      t.isActive ? "bg-secondary text-secondary-foreground" : "bg-card text-muted-foreground",
                    )}
                  >
                    {t.isActive ? "Active" : "Deactivated"}
                  </span>
                </header>
                <p className="text-sm text-muted-foreground">
                  QR code ending <span className="font-mono font-bold text-foreground">…{t.tokenEnd}</span>
                </p>
                <footer className="flex flex-wrap gap-2">
                  {t.isActive && (
                    <Link href={`/admin/tables/print?table=${t.id}`} className={cn(buttonVariants({ variant: "outline", size: "sm" }), "no-underline")}>
                      <Printer aria-hidden="true" />
                      Print<span className="visually-hidden"> Table {t.number}</span>
                    </Link>
                  )}
                  {t.isActive && (
                    <Button variant="outline" size="sm" disabled={busy === t.id} onClick={() => setRotating(t)}>
                      <RefreshCw aria-hidden="true" />
                      Rotate QR<span className="visually-hidden"> for Table {t.number}</span>
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={busy === t.id}
                    aria-busy={busy === t.id}
                    onClick={() =>
                      run(t.id, () => setTableActiveAction({ id: t.id, active: !t.isActive }), t.isActive ? `Table ${t.number} deactivated.` : `Table ${t.number} is back.`)
                    }
                  >
                    {t.isActive ? "Deactivate" : "Reactivate"}
                    <span className="visually-hidden"> Table {t.number}</span>
                  </Button>
                </footer>
              </article>
            </li>
          );
        })}
      </ul>

      <ModalDialog open={rotating !== null} onClose={() => setRotating(null)} labelledBy={`${uid}-rotate-title`} describedBy={`${uid}-rotate-desc`}>
        {rotating && (
          <div className="flex flex-col gap-4 p-6">
            <h2 id={`${uid}-rotate-title`} className="font-heading text-3xl">
              Rotate Table {rotating.number}&apos;s QR code?
            </h2>
            <p id={`${uid}-rotate-desc`} className="text-[15px]">
              The printed code stops working. Print the new one.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setRotating(null)}>
                Keep the current code
              </Button>
              <Button
                type="button"
                onClick={() => {
                  const t = rotating;
                  setRotating(null);
                  void run(t.id, () => rotateTableTokenAction({ id: t.id }), `Table ${t.number} has a new QR code. Print it.`);
                }}
              >
                Rotate QR code
              </Button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
