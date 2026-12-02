"use client";

import { useId, useState } from "react";
import { CircleAlert, Minus, Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import type { BagLineInput } from "@/lib/bag/bag";
import { MAX_LINE_QUANTITY } from "@/lib/bag/bag";
import { defaultSelection, priceSelection } from "@/lib/catalog/pricing";
import { formatPeso, formatPesoShort } from "@/lib/money";
import type { MenuProduct } from "@/lib/services/catalog";
import { ProductPhoto } from "./product-photo";

/** The product dialog: options, quantity and live price, then "Add to bag". */
export function ProductDialog({
  product,
  onClose,
  onAdd,
}: {
  product: MenuProduct | null;
  onClose: () => void;
  onAdd: (line: BagLineInput) => void;
}) {
  const uid = useId();
  return (
    <ModalDialog open={product !== null} onClose={onClose} labelledBy={`${uid}-title`} className="max-w-xl">
      {/* Keyed by product so each opening starts from that product's defaults. */}
      {product && <ProductDialogBody key={product.id} product={product} titleId={`${uid}-title`} onClose={onClose} onAdd={onAdd} />}
    </ModalDialog>
  );
}

function ProductDialogBody({
  product,
  titleId,
  onClose,
  onAdd,
}: {
  product: MenuProduct;
  titleId: string;
  onClose: () => void;
  onAdd: (line: BagLineInput) => void;
}) {
  const [selected, setSelected] = useState<string[]>(() => defaultSelection(product.optionGroups));
  const [quantity, setQuantity] = useState(1);
  const priced = priceSelection(product.priceCents, product.optionGroups, selected);
  const soldOut = !product.isAvailable;

  const chooseOne = (groupOptionIds: string[], optionId: string | null) =>
    setSelected((prev) => [...prev.filter((id) => !groupOptionIds.includes(id)), ...(optionId ? [optionId] : [])]);
  const toggle = (optionId: string, on: boolean) =>
    setSelected((prev) => (on ? [...prev, optionId] : prev.filter((id) => id !== optionId)));

  return (
    <form
      method="dialog"
      className="flex flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (!priced.ok || soldOut) return;
        onAdd({
          productId: product.id,
          name: product.name,
          unitPriceCents: priced.unitPriceCents,
          optionIds: selected,
          optionSummary: priced.summary,
          quantity,
        });
      }}
    >
      <div className="relative">
        <ProductPhoto imageKey={product.imageKey} name={product.name} sizes="(min-width: 640px) 576px, 100vw" className="rounded-none" />
        <Button
          type="button"
          variant="secondary"
          size="icon"
          aria-label="Close"
          onClick={onClose}
          className="absolute top-3 right-3 shadow-card"
        >
          <X aria-hidden="true" />
        </Button>
      </div>

      <div className="flex flex-col gap-5 p-5 sm:p-6">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <h1 id={titleId} className="font-heading text-3xl">
              {product.name}
            </h1>
            <span className="text-lg font-extrabold">{formatPesoShort(product.priceCents)}</span>
          </div>
          {product.description && <p className="text-muted-foreground">{product.description}</p>}
          {soldOut && (
            <p className="mt-1 rounded-md bg-muted px-3 py-2 text-sm font-bold">Sold out for now. Check back later today.</p>
          )}
        </div>

        {product.optionGroups.map((group) => {
          const ids = group.options.map((o) => o.id);
          const single = group.maxSelect === 1;
          const chosen = selected.filter((id) => ids.includes(id));
          const hint = single
            ? group.minSelect === 1
              ? "Choose one"
              : "Optional"
            : `Choose up to ${group.maxSelect}`;
          return (
            <fieldset key={group.id} disabled={soldOut} className="flex flex-col gap-1">
              <legend className="mb-1 flex w-full items-baseline justify-between">
                <span className="font-extrabold">{group.name}</span>
                <span className="text-sm text-muted-foreground">{hint}</span>
              </legend>
              {single && group.minSelect === 0 && (
                <OptionRow
                  type="radio"
                  name={group.id}
                  label="None"
                  checked={chosen.length === 0}
                  onChange={() => chooseOne(ids, null)}
                />
              )}
              {group.options.map((option) => (
                <OptionRow
                  key={option.id}
                  type={single ? "radio" : "checkbox"}
                  name={group.id}
                  label={option.name}
                  extra={option.priceDeltaCents}
                  checked={selected.includes(option.id)}
                  disabled={!single && !selected.includes(option.id) && chosen.length >= group.maxSelect}
                  onChange={(on) => (single ? chooseOne(ids, option.id) : toggle(option.id, on))}
                />
              ))}
            </fieldset>
          );
        })}

        {!priced.ok && !soldOut && (
          <p className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
            {priced.error}
          </p>
        )}

      </div>
      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-card px-5 py-4 sm:px-6">
        <div role="group" aria-label="Quantity" className="flex items-center rounded-full border border-input">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="One less"
            disabled={soldOut || quantity <= 1}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
          >
            <Minus aria-hidden="true" />
          </Button>
          <output className="min-w-8 text-center font-extrabold" aria-live="polite">
            {quantity}
          </output>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="One more"
            disabled={soldOut || quantity >= MAX_LINE_QUANTITY}
            onClick={() => setQuantity((q) => Math.min(MAX_LINE_QUANTITY, q + 1))}
          >
            <Plus aria-hidden="true" />
          </Button>
        </div>
        <Button type="submit" size="lg" autoFocus disabled={soldOut || !priced.ok} className="min-w-0 flex-1">
          {soldOut ? (
            "Sold out"
          ) : (
            <>
              Add<span className="hidden min-[420px]:inline"> to bag</span>
              {priced.ok && ` · ${formatPeso(priced.unitPriceCents * quantity)}`}
            </>
          )}
        </Button>
      </div>
    </form>
  );
}

function OptionRow({
  type,
  name,
  label,
  extra,
  checked,
  disabled,
  onChange,
}: {
  type: "radio" | "checkbox";
  name: string;
  label: string;
  extra?: number;
  checked: boolean;
  disabled?: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-md px-2 transition-colors duration-150 has-checked:bg-secondary has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-5 shrink-0 accent-primary"
      />
      <span className="flex-1">{label}</span>
      {extra ? <span className="text-sm text-muted-foreground">+{formatPesoShort(extra)}</span> : null}
    </label>
  );
}
