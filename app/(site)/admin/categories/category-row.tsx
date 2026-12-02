"use client";

import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import {
  createCategoryAction,
  deleteCategoryAction,
  updateCategoryAction,
  type CategoryFormState,
} from "./actions";

const initial: CategoryFormState = { attempt: 0 };

function CategoryFields({ idPrefix, state, name, sortOrder }: { idPrefix: string; state: CategoryFormState; name?: string; sortOrder: number }) {
  return (
    <div className="grid gap-4 sm:grid-cols-[1fr_8rem]">
      <TextField
        id={`${idPrefix}-name`}
        name="name"
        label="Name"
        required
        maxLength={40}
        defaultValue={name}
        errorText="Enter a category name."
        serverError={state.fieldErrors?.name}
      />
      <TextField
        id={`${idPrefix}-sort`}
        name="sortOrder"
        label="Position"
        type="number"
        inputMode="numeric"
        min={0}
        max={999}
        required
        defaultValue={sortOrder}
        errorText="Use a whole number from 0 to 999."
        serverError={state.fieldErrors?.sortOrder}
      />
    </div>
  );
}

export function AddCategoryForm({ nextSortOrder }: { nextSortOrder: number }) {
  const [state, action, pending] = useActionState(createCategoryAction, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  useEffect(() => {
    if (state.ok) {
      toast.success(state.message ?? "Added.");
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} action={action} className="mt-4 flex flex-col gap-4">
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />
      <CategoryFields idPrefix="new-category" state={state} sortOrder={nextSortOrder} />
      <Button type="submit" disabled={pending} className="self-start">
        {pending ? "Adding…" : "Add category"}
      </Button>
    </form>
  );
}

export function CategoryRow({ id, name, sortOrder, productCount }: { id: string; name: string; sortOrder: number; productCount: number }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [deleteError, setDeleteError] = useState<string>();
  const [deleting, startDelete] = useTransition();
  const [state, action, pending] = useActionState(async (prev: CategoryFormState, formData: FormData) => {
    const next = await updateCategoryAction(prev, formData);
    if (next.ok) {
      toast.success(next.message ?? "Saved.");
      setEditing(false);
    }
    return next;
  }, initial);
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  const titleId = `delete-${id}-title`;
  const messageId = `delete-${id}-message`;

  return (
    <li className="py-3">
      {editing ? (
        <form ref={formRef} action={action} className="flex flex-col gap-4">
          <input type="hidden" name="id" value={id} />
          <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />
          <CategoryFields idPrefix={`category-${id}`} state={state} name={name} sortOrder={sortOrder} />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </Button>
            <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="font-bold">{name}</p>
            <p className="text-sm text-muted-foreground">
              Position {sortOrder} · {productCount} {productCount === 1 ? "product" : "products"}
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={() => setEditing(true)}>
            <Pencil aria-hidden="true" />
            Edit<span className="visually-hidden"> {name}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              setDeleteError(undefined);
              setConfirming(true);
            }}
          >
            <Trash2 aria-hidden="true" />
            Delete<span className="visually-hidden"> {name}</span>
          </Button>
        </div>
      )}

      <ModalDialog open={confirming} onClose={() => setConfirming(false)} labelledBy={titleId} describedBy={messageId}>
        <div className="flex flex-col gap-4 p-6">
          <h1 id={titleId} className="font-heading text-2xl">
            Delete “{name}”?
          </h1>
          <p id={messageId} className="text-muted-foreground">
            It will be removed from the menu. Categories with products can&apos;t be deleted.
          </p>
          {deleteError && (
            <p role="alert" className="rounded-md bg-destructive-soft px-4 py-3 text-sm font-semibold text-destructive">
              {deleteError}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" autoFocus onClick={() => setConfirming(false)}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={deleting}
              onClick={() =>
                startDelete(async () => {
                  const result = await deleteCategoryAction(id);
                  if (result.ok) {
                    setConfirming(false);
                    toast.success(`Deleted “${name}”.`);
                  } else {
                    setDeleteError(result.message);
                  }
                })
              }
            >
              {deleting ? "Deleting…" : "Delete category"}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </li>
  );
}
