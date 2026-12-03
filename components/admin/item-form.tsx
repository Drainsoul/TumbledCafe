"use client";

import { useActionState, useEffect, useId, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Archive, CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { archiveItemAction, createItemAction, updateItemAction, type ItemFormState } from "@/app/(site)/admin/inventory/actions";
import type { StockUnit } from "@/lib/db/schema";
import { AMOUNT_PATTERN, UNIT_OPTIONS, unitSuffix } from "@/lib/inventory/units";
import { cn } from "@/lib/utils";

const initial: ItemFormState = { attempt: 0 };
const UNIT_HINT = "The unit can't change later.";

/** Create or edit a storeroom item. The unit is chosen once, on create. */
export function ItemForm({ item }: { item?: { id: string; name: string; unit: StockUnit; lowStockThreshold: number } }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(item ? updateItemAction : createItemAction, initial);
  const uid = useId();
  const ids = { title: `${uid}-title`, unit: `${uid}-unit` };
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  // Controlled fields: React resets uncontrolled ones after every action, which would lose input on errors.
  const [name, setName] = useState(item?.name ?? "");
  const [unit, setUnit] = useState<StockUnit | "">(item?.unit ?? "");
  const [openingQty, setOpeningQty] = useState("");
  const [lowStockThreshold, setLowStockThreshold] = useState(item ? String(item.lowStockThreshold) : "");

  // Edits stay on the page: confirm and refresh the history and heading. (Creates redirect to the list.)
  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Saved.");
      router.refresh();
    }
  }, [state, router]);

  const suffix = unit ? unitSuffix(unit) : undefined;
  const unitError = state.fieldErrors?.unit;

  return (
    <form ref={formRef} action={action} aria-labelledby={ids.title} className="flex max-w-2xl flex-col gap-6">
      <h2 id={ids.title} className={item ? "font-heading text-2xl" : "visually-hidden"}>
        {item ? "Item details" : "New item"}
      </h2>
      {item && <input type="hidden" name="id" value={item.id} />}

      <p className="text-sm text-muted-foreground">
        Fields marked <span className="text-destructive">*</span> are required.
      </p>
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />

      <div className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
        <TextField
          id="item-name"
          name="name"
          label="Name"
          required
          markRequired
          maxLength={60}
          autoComplete="off"
          value={name}
          onChange={(e) => setName(e.target.value)}
          errorText="Enter an item name."
          serverError={state.fieldErrors?.name}
        />

        {item ? (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm font-bold">Unit</p>
            <p className="text-sm text-muted-foreground">{UNIT_HINT}</p>
            <p className="font-semibold">{UNIT_OPTIONS.find((u) => u.value === item.unit)?.label ?? item.unit}</p>
          </div>
        ) : (
          <div className="field flex flex-col gap-1.5">
            <Label htmlFor={ids.unit} className="text-sm font-bold">
              Unit
              <span aria-hidden="true" className="text-destructive">
                *
              </span>
            </Label>
            <p id={`${ids.unit}-hint`} className="field-rules text-sm text-muted-foreground">
              {UNIT_HINT}
            </p>
            <select
              id={ids.unit}
              name="unit"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value as StockUnit | "")}
              aria-describedby={[`${ids.unit}-hint`, unitError && `${ids.unit}-server-error`].filter(Boolean).join(" ")}
              aria-invalid={unitError ? true : undefined}
              data-error={`${ids.unit}-error`}
              className="h-11 max-w-xs cursor-pointer rounded-full border border-input bg-card px-4 text-base"
            >
              <option value="" disabled>
                Choose a unit
              </option>
              {UNIT_OPTIONS.map((u) => (
                <option key={u.value} value={u.value}>
                  {u.label}
                </option>
              ))}
            </select>
            <p id={`${ids.unit}-error`} className="field-error items-start gap-1.5 text-sm font-semibold text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
              <span>Choose a unit.</span>
            </p>
            {unitError && (
              <p id={`${ids.unit}-server-error`} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
                <span>{unitError}</span>
              </p>
            )}
          </div>
        )}

        {!item && (
          <div className="max-w-xs">
            <TextField
              id="item-opening"
              name="openingQty"
              label="Opening amount"
              hint="What you have now. Leave empty for 0."
              suffix={suffix}
              inputMode="numeric"
              autoComplete="off"
              pattern={AMOUNT_PATTERN}
              value={openingQty}
              onChange={(e) => setOpeningQty(e.target.value)}
              errorText="Use a whole number, like 500."
              serverError={state.fieldErrors?.openingQty}
            />
          </div>
        )}

        <div className="max-w-xs">
          <TextField
            id="item-low"
            name="lowStockThreshold"
            label="Low-stock level"
            hint="Flag the item for restocking at or below this amount."
            suffix={suffix}
            inputMode="numeric"
            autoComplete="off"
            required
            markRequired
            pattern={AMOUNT_PATTERN}
            value={lowStockThreshold}
            onChange={(e) => setLowStockThreshold(e.target.value)}
            errorText="Use a whole number, like 500."
            serverError={state.fieldErrors?.lowStockThreshold}
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : item ? "Save changes" : "Add item"}
        </Button>
        <Link href="/admin/inventory" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "h-auto min-h-12 shrink py-2 text-center whitespace-normal no-underline")}>
          {item ? "Back to inventory" : "Cancel"}
        </Link>
        {item && <ArchiveItemButton id={item.id} name={item.name} />}
      </div>
    </form>
  );
}

function ArchiveItemButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [refusal, setRefusal] = useState<{ message: string; attempt: number }>();
  const [busy, startTransition] = useTransition();
  const uid = useId();
  const close = () => {
    setOpen(false);
    setRefusal(undefined);
  };
  return (
    <>
      <Button type="button" variant="destructive" size="lg" className="ml-auto" onClick={() => setOpen(true)}>
        <Archive aria-hidden="true" />
        Archive
      </Button>
      <ModalDialog open={open} onClose={close} labelledBy={`${uid}-title`} describedBy={`${uid}-message`}>
        <div className="flex flex-col gap-4 p-6">
          <h1 id={`${uid}-title`} className="font-heading text-2xl">
            Archive “{name}”?
          </h1>
          <p id={`${uid}-message`} className="text-muted-foreground">
            It leaves the inventory list. Its stock history is kept.
          </p>
          <FormAlert message={refusal?.message} version={refusal?.attempt} />
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" autoFocus onClick={close}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() =>
                startTransition(async () => {
                  let result: Awaited<ReturnType<typeof archiveItemAction>>;
                  try {
                    result = await archiveItemAction(id);
                  } catch {
                    result = { ok: false, message: "Couldn't archive it. Check your connection and try again." };
                  }
                  if (!result.ok) {
                    setRefusal((prev) => ({ message: result.message ?? "Couldn't archive it.", attempt: (prev?.attempt ?? 0) + 1 }));
                    return;
                  }
                  setOpen(false);
                  toast.success(`Archived “${name}”.`);
                  router.push("/admin/inventory");
                })
              }
            >
              {busy ? "Archiving…" : "Archive item"}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
