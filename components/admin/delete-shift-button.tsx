"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { deleteShiftAction } from "@/app/(site)/admin/shifts/actions";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";

/** Take an upcoming shift off the schedule, after a confirmation. */
export function DeleteShiftButton({ shiftId, label }: { shiftId: string; label: string }) {
  const router = useRouter();
  const uid = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [, startTransition] = useTransition();

  async function remove() {
    setSaving(true);
    const result = await deleteShiftAction({ shiftId }).catch(() => ({ ok: false as const, message: "Couldn't reach the server. Check the connection and try again." }));
    setSaving(false);
    setOpen(false);
    if (!result.ok) {
      toast.error(result.message);
      return;
    }
    toast.success("Shift removed.");
    startTransition(() => router.refresh());
  }

  return (
    <>
      <Button variant="ghost" size="sm" className="self-start" onClick={() => setOpen(true)}>
        Remove<span className="visually-hidden"> shift for {label}</span>
      </Button>
      <ModalDialog open={open} onClose={() => setOpen(false)} labelledBy={`${uid}-title`}>
        <div className="flex flex-col gap-4 p-6">
          <h2 id={`${uid}-title`} className="font-heading text-3xl">
            Remove this shift?
          </h2>
          <p className="text-[15px]">{label}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button type="button" variant="destructive" disabled={saving} aria-busy={saving} onClick={remove}>
              Remove shift
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
