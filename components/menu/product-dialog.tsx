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
    <ModalDialog open={product !== null} onClose={onClose} labelledBy={`${uid}-title`} className="max-w-lg overflow-hidden">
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
      className="flex max-h-[calc(100dvh-2rem)] flex-col"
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
      <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:thin]">
        {product.imageKey ? (
          <div className="relative">
            <ProductPhoto
              imageKey={product.imageKey}
              name={product.name}
              sizes="(min-width: 640px) 512px, 100vw"
              className="aspect-[4/3] max-h-64 w-full rounded-none"
            />
            <Button
              type="button"
              variant="secondary"
              size="icon"
              aria-label="Close"
              onClick={onClose}
              className="absolute top-3 right-3 border border-border/80 bg-card/95 text-foreground shadow-card backdrop-blur-xs hover:bg-card"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        ) : (
          <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-border bg-card/95 px-5 py-3.5 backdrop-blur-xs sm:px-6">
            <div className="min-w-0">
              <h1 id={titleId} className="font-heading text-2xl leading-tight">
                {product.name}
              </h1>
              <p className="text-sm font-extrabold text-primary tabular-nums">{formatPesoShort(product.priceCents)}</p>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close"
              onClick={onClose}
              className="shrink-0 text-muted-foreground hover:text-foreground"
            >
              <X aria-hidden="true" />
            </Button>
          </div>
        )}

        <div className="flex flex-col gap-5 p-5 sm:p-6">
          {product.imageKey ? (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <h1 id={titleId} className="font-heading text-2xl sm:text-3xl">
                  {product.name}
                </h1>
                <span className="text-lg font-extrabold tabular-nums">{formatPesoShort(product.priceCents)}</span>
              </div>
              {product.description && <p className="text-sm leading-relaxed text-muted-foreground">{product.description}</p>}
            </div>
          ) : (
            product.description && <p className="text-sm leading-relaxed text-muted-foreground">{product.description}</p>
          )}

          {soldOut && (
            <p className="rounded-lg border border-border bg-muted px-3.5 py-2.5 text-sm font-semibold text-foreground">
              Sold out for now. Check back later today.
            </p>
          )}

          {product.optionGroups.map((group) => {
            const ids = group.options.map((o) => o.id);
            const single = group.maxSelect === 1;
            const chosen = selected.filter((id) => ids.includes(id));
            const required = group.minSelect >= 1;
            const hint = single
              ? required
                ? "Required"
                : "Optional"
              : `Choose up to ${group.maxSelect}`;
            return (
              <fieldset key={group.id} disabled={soldOut} className="flex flex-col gap-2">
                <legend className="mb-1.5 flex w-full items-baseline justify-between gap-2">
                  <span className="text-sm font-semibold tracking-tight text-foreground">{group.name}</span>
                  <span className="text-xs font-medium text-muted-foreground">{hint}</span>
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
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-border bg-card px-5 py-4 sm:px-6">
        <div role="group" aria-label="Quantity" className="flex items-center rounded-md border border-input bg-background">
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
          <output className="min-w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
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
        <Button
          type="submit"
          size="lg"
          autoFocus
          disabled={soldOut || !priced.ok}
          className={soldOut || !priced.ok ? "min-w-0 flex-1" : "min-w-0 flex-1 justify-between px-5 tabular-nums"}
        >
          {soldOut ? (
            "Sold out"
          ) : priced.ok ? (
            <>
              <span>
                Add<span className="hidden min-[420px]:inline"> to bag</span>
              </span>
              <span>{formatPeso(priced.unitPriceCents * quantity)}</span>
            </>
          ) : (
            "Select required options"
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
    <label className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border border-border bg-card px-3.5 py-2 text-sm motion-safe:transition-colors duration-150 hover:bg-muted/70 has-checked:border-primary has-checked:bg-secondary/60 has-disabled:cursor-not-allowed has-disabled:opacity-60">
      <input
        type={type}
        name={name}
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 shrink-0 accent-primary"
      />
      <span className="flex-1 font-medium text-foreground">{label}</span>
      {extra ? <span className="text-sm font-semibold text-muted-foreground tabular-nums">+{formatPesoShort(extra)}</span> : null}
    </label>
  );
}
