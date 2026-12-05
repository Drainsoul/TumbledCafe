"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CircleAlert, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { setStaffActiveAction } from "@/app/(site)/admin/staff/actions";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";

/** Deactivate (with a confirmation) or reactivate a staff account. */
export function StaffActiveButton({ staffId, name, active }: { staffId: string; name: string; active: boolean }) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  async function change(next: boolean) {
    setSaving(true);
    setError(null);
    const result = await setStaffActiveAction({ targetId: staffId, active: next }).catch(() => ({
      ok: false as const,
      message: "Couldn't reach the server. Check the connection and try again.",
    }));
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOpen(false);
    toast.success(next ? `${name} can log in again.` : `${name} is deactivated.`);
    startTransition(() => router.refresh());
  }

  return (
    <section aria-labelledby={`${uid}-title`} className="flex max-w-2xl flex-col gap-3">
      <h2 id={`${uid}-title`} className="font-heading text-2xl">
        {active ? "Deactivate" : "Reactivate"}
      </h2>
      <p className="text-sm text-muted-foreground">
        {active
          ? "A deactivated account can't log in or use any screen. Their order history stays."
          : "They can log in again with their current password."}
      </p>
      {error && !open && (
        <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-destructive">
          <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      <div>
        {active ? (
          <Button variant="destructive" size="lg" onClick={() => setOpen(true)}>
            Deactivate {name}
          </Button>
        ) : (
          <Button size="lg" disabled={saving} aria-busy={saving} onClick={() => change(true)}>
            {saving && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Reactivate {name}
          </Button>
        )}
      </div>

      <ModalDialog open={open} onClose={() => setOpen(false)} labelledBy={`${uid}-dialog-title`} describedBy={`${uid}-dialog-desc`}>
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`${uid}-dialog-title`} className="font-heading text-3xl">
            Deactivate {name}?
          </h2>
          <p id={`${uid}-dialog-desc`} className="text-[15px]">
            They lose access to every screen straight away. You can reactivate them later.
          </p>
          {error && (
            <p role="alert" className="flex items-center gap-1.5 text-sm font-bold text-destructive">
              <CircleAlert className="size-4 shrink-0" aria-hidden="true" />
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Keep active
            </Button>
            <Button type="button" variant="destructive" disabled={saving} aria-busy={saving} onClick={() => change(false)}>
              {saving && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Deactivate
            </Button>
          </div>
        </div>
      </ModalDialog>
    </section>
  );
}
