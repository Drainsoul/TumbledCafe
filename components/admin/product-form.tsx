"use client";

import { useActionState, useId, useRef, useState, useTransition } from "react";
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
import { archiveProductAction, saveProductAction, type ProductFormState } from "@/app/(site)/admin/products/actions";
import { cn } from "@/lib/utils";
import type { ProductFormValues } from "@/lib/validation/catalog";
import { ImageUploader } from "./image-uploader";
import { RecipeEditor, fromRecipeRows, toRecipeRows, type RecipeItem, type RecipeRow } from "./recipe-editor";
import { OptionGroupsEditor, fromEditorGroups, toEditorGroups, type EditorGroup } from "./option-groups-editor";

const initial: ProductFormState = { attempt: 0 };

export function ProductForm({
  product,
  categories,
  stockItems,
}: {
  product?: ProductFormValues & { id: string; recipe?: { itemId: string; qtyPerUnit: string }[] };
  categories: { id: string; name: string }[];
  stockItems: RecipeItem[];
}) {
  const [state, action, pending] = useActionState(saveProductAction, initial);
  const uid = useId();
  const ids = { title: `${uid}-title`, category: `${uid}-category`, description: `${uid}-description`, options: `${uid}-options`, recipe: `${uid}-recipe` };
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);

  // Controlled fields: React resets uncontrolled ones after every action, which would lose input on errors.
  const [name, setName] = useState(product?.name ?? "");
  const [categoryId, setCategoryId] = useState(product?.categoryId ?? categories[0]?.id ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [price, setPrice] = useState(product?.price ?? "");
  const [isAvailable, setIsAvailable] = useState(product?.isAvailable ?? true);
  const [imageKey, setImageKey] = useState<string | null>(product?.imageKey ?? null);
  const [groups, setGroups] = useState<EditorGroup[]>(() => toEditorGroups(product?.optionGroups ?? []));

  const [recipeRows, setRecipeRows] = useState<RecipeRow[]>(() => toRecipeRows(product?.recipe ?? []));

  return (
    <form ref={formRef} action={action} aria-labelledby={ids.title} className="flex max-w-3xl flex-col gap-6">
      <h2 id={ids.title} className="visually-hidden">
        {product ? `Edit ${product.name}` : "New product"}
      </h2>
      {product && <input type="hidden" name="id" value={product.id} />}
      <input type="hidden" name="imageKey" value={imageKey ?? ""} />
      <input type="hidden" name="optionGroups" value={JSON.stringify(fromEditorGroups(groups))} />

      <input type="hidden" name="recipe" value={JSON.stringify(fromRecipeRows(recipeRows))} />

      <p className="text-sm text-muted-foreground">
        Fields marked <span className="text-destructive">*</span> are required.
      </p>
      <FormAlert message={state.message} version={state.attempt} />

      <section className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
        <TextField
          id="product-name"
          name="name"
          label="Name"
          required
          markRequired
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          errorText="Enter a product name."
          serverError={state.fieldErrors?.name}
        />
        <div className="field flex flex-col gap-1.5">
          <Label htmlFor={ids.category} className="text-sm font-bold">
            Category
            <span aria-hidden="true" className="text-destructive">
              *
            </span>
          </Label>
          <select
            id={ids.category}
            name="categoryId"
            required
            value={categoryId}
            onChange={(e) => setCategoryId(e.target.value)}
            aria-invalid={state.fieldErrors?.categoryId ? true : undefined}
            aria-describedby={state.fieldErrors?.categoryId ? `${ids.category}-error` : undefined}
            className="h-11 rounded-full border border-input bg-card px-4 text-base"
          >
            {categories.length === 0 && <option value="">Add a category first</option>}
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {state.fieldErrors?.categoryId && (
            <p id={`${ids.category}-error`} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
              {state.fieldErrors.categoryId}
            </p>
          )}
        </div>
        <TextField
          id="product-price"
          name="price"
          label="Price (₱)"
          inputMode="decimal"
          required
          markRequired
          pattern="\s*₱?\s*[0-9][0-9,]*(\.[0-9]{1,2})?\s*"
          hint="Like 160 or 160.50"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          errorText="Enter a price like 160 or 160.50"
          serverError={state.fieldErrors?.price}
          className="max-w-48"
        />
        <div className="field flex flex-col gap-1.5">
          <Label htmlFor={ids.description} className="text-sm font-bold">
            Description
          </Label>
          <p id={`${ids.description}-hint`} className="text-sm text-muted-foreground">
            One or two short lines customers see on the menu.
          </p>
          <textarea
            id={ids.description}
            name="description"
            rows={3}
            maxLength={300}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            aria-describedby={`${ids.description}-hint`}
            className="rounded-lg border border-input bg-card px-4 py-3 text-base"
          />
        </div>
        <label className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
          <input
            type="checkbox"
            name="isAvailable"
            checked={isAvailable}
            onChange={(e) => setIsAvailable(e.target.checked)}
            className="size-5 accent-primary"
          />
          Available to order
        </label>
      </section>

      <section className="rounded-lg border border-border bg-card p-5 shadow-card">
        <ImageUploader value={imageKey} onChange={setImageKey} productName={name} serverError={state.fieldErrors?.imageKey} />
      </section>

      <section aria-labelledby={ids.options} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id={ids.options} className="font-heading text-2xl">
          Options
        </h2>
        <p className="text-sm text-muted-foreground">Choices like size, milk or sweetness, with any extra price.</p>
        <OptionGroupsEditor groups={groups} onChange={setGroups} errors={state.groupErrors} />
      </section>

      <section aria-labelledby={ids.recipe} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
        <h2 id={ids.recipe} className="font-heading text-2xl">
          Recipe
        </h2>
        <p className="text-sm text-muted-foreground">
          What one unit uses from stock. Leave empty if you don&apos;t track stock for this product.
        </p>
        <RecipeEditor rows={recipeRows} onChange={setRecipeRows} items={stockItems} errors={state.recipeErrors} />
      </section>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" disabled={pending}>
          {pending ? "Saving…" : product ? "Save changes" : "Add product"}
        </Button>
        <Link href="/admin/products" className={cn(buttonVariants({ variant: "ghost", size: "lg" }), "no-underline")}>
          Cancel
        </Link>
        {product && <ArchiveButton id={product.id} name={product.name} />}
      </div>
    </form>
  );
}

function ArchiveButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  const uid = useId();
  return (
    <>
      <Button type="button" variant="destructive" size="lg" className="ml-auto" onClick={() => setOpen(true)}>
        <Archive aria-hidden="true" />
        Archive
      </Button>
      <ModalDialog open={open} onClose={() => setOpen(false)} labelledBy={`${uid}-title`} describedBy={`${uid}-message`}>
        <div className="flex flex-col gap-4 p-6">
          <h1 id={`${uid}-title`} className="font-heading text-2xl">
            Archive “{name}”?
          </h1>
          <p id={`${uid}-message`} className="text-muted-foreground">
            It leaves the menu and the admin list. Past orders keep showing it.
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="ghost" autoFocus onClick={() => setOpen(false)}>
              Keep it
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={busy}
              onClick={() =>
                startTransition(async () => {
                  const result = await archiveProductAction(id);
                  if (!result.ok) {
                    toast.error(result.message ?? "Couldn't archive it.");
                    return;
                  }
                  toast.success(`Archived “${name}”.`);
                  router.push("/admin/products");
                })
              }
            >
              {busy ? "Archiving…" : "Archive product"}
            </Button>
          </div>
        </div>
      </ModalDialog>
    </>
  );
}
