"use client";

import { useEffect, useId, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { recordMovementAction, type MovementResult } from "@/app/(site)/admin/inventory/actions";
import type { StockUnit } from "@/lib/db/schema";
import { movementTitle, movementToast, type MovementKind } from "@/lib/inventory/display";
import { AMOUNT_PATTERN, formatQty, unitSuffix } from "@/lib/inventory/units";

export type MovementTarget = { id: string; name: string; unit: StockUnit; qtyOnHand: number };

const TRANSPORT_ERROR = "Couldn't save. Check your connection and try again.";

const COPY: Record<MovementKind, { label: string; submit: string; noteHint?: string }> = {
  restock: { label: "Amount received", submit: "Add stock" },
  adjust: { label: "Counted amount", submit: "Save count" },
  waste: { label: "Amount wasted", submit: "Record waste", noteHint: "Like “Spilled” or “Past its date”." },
};

/** Restock, count or waste for one item, in a modal. Closes, refreshes the page and toasts the new on-hand amount on success. */
export function StockMovementDialog({
  item,
  kind,
  onClose,
  onSaved,
}: {
  item: MovementTarget | null;
  kind: MovementKind;
  onClose: () => void;
  /** Called with the item's id after a successful save, just before the dialog closes. */
  onSaved?: (id: string) => void;
}) {
  const uid = useId();
  return (
    <ModalDialog open={item !== null} onClose={onClose} labelledBy={`${uid}-title`}>
      {item && <MovementForm key={`${item.id}-${kind}`} titleId={`${uid}-title`} item={item} kind={kind} onClose={onClose} onSaved={onSaved} />}
    </ModalDialog>
  );
}

/** Mounted only while the dialog is open, so useFormA11y finds the form. */
function MovementForm({
  titleId,
  item,
  kind,
  onClose,
  onSaved,
}: {
  titleId: string;
  item: MovementTarget;
  kind: MovementKind;
  onClose: () => void;
  onSaved?: (id: string) => void;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<{ error: Extract<MovementResult, { ok: false }>; attempt: number }>();
  const copy = COPY[kind];
  const unitText = unitSuffix(item.unit);
  const onHand = formatQty(item.qtyOnHand, item.unit);

  // A field error has no form-level alert to read, so move focus to the field it describes.
  useEffect(() => {
    const field = result?.error.field;
    if (field) (formRef.current?.elements.namedItem(field) as HTMLInputElement | null)?.focus();
  }, [result]);

  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    startTransition(async () => {
      let res: MovementResult;
      try {
        res = await recordMovementAction(item.id, {
          kind,
          amount: String(data.get("amount") ?? ""),
          note: String(data.get("note") ?? ""),
        });
      } catch {
        // The request itself failed (offline, server error). Keep the dialog open and let them retry.
        res = { ok: false, message: TRANSPORT_ERROR };
      }
      if (!res.ok) {
        setResult((prev) => ({ error: res, attempt: (prev?.attempt ?? 0) + 1 }));
        return;
      }
      onSaved?.(item.id);
      onClose();
      router.refresh();
      // After the modal has closed: a toast shown while the page is inert would be missed.
      setTimeout(() => toast.success(movementToast(item.name, res.qtyAfter, item.unit)), 50);
    });
  };

  const error = result?.error;
  const clearFieldError = (field: "amount" | "note") => {
    if (error?.field === field) setResult(undefined);
  };

  return (
    <form ref={formRef} onSubmit={submit} aria-labelledby={titleId} className="flex flex-col gap-5 p-6">
      <h1 id={titleId} className="font-heading text-2xl">
        {movementTitle(kind, item.name)}
      </h1>
      <FormAlert message={error && !error.field ? error.message : undefined} version={result?.attempt} />
      <TextField
        id="movement-amount"
        name="amount"
        label={copy.label}
        hint={kind === "adjust" ? `On hand now: ${onHand}. Enter the total you counted.` : `On hand now: ${onHand}.`}
        suffix={unitText}
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        required
        pattern={AMOUNT_PATTERN}
        autoFocus
        onChange={() => clearFieldError("amount")}
        errorText="Use a whole number, like 500."
        serverError={error?.field === "amount" ? error.message : undefined}
      />
      <TextField
        id="movement-note"
        name="note"
        label="Note (optional)"
        hint={copy.noteHint}
        maxLength={200}
        autoComplete="off"
        onChange={() => clearFieldError("note")}
        errorText="Use 200 characters or fewer."
        serverError={error?.field === "note" ? error.message : undefined}
      />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : copy.submit}
        </Button>
      </div>
    </form>
  );
}
