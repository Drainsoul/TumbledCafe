"use client";

import { Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { formatPesoShort } from "@/lib/money";
import type { MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { ProductPhoto } from "./product-photo";

const CARD_SIZES = "(min-width: 1280px) 300px, (min-width: 640px) 33vw, 50vw";

/** Layout A product card. The whole card opens the product; + adds (or opens it to pick options). */
export function ProductCard({
  product,
  eager,
  onOpen,
  onQuickAdd,
}: {
  product: MenuProduct;
  eager?: boolean;
  onOpen: () => void;
  onQuickAdd: () => void;
}) {
  const soldOut = !product.isAvailable;
  return (
    <article
      className={cn(
        "relative flex flex-col gap-2 rounded-lg border border-border bg-card p-2.5 shadow-card transition-shadow duration-200 has-[button:hover]:shadow-float sm:p-3",
        soldOut && "opacity-80",
      )}
    >
      <div className="relative">
        <ProductPhoto imageKey={product.imageKey} name={product.name} sizes={CARD_SIZES} eager={eager} />
        {soldOut && (
          <Badge className="absolute top-2 left-2 bg-card text-foreground" variant="outline">
            Sold out
          </Badge>
        )}
      </div>
      <h3 className="text-[15px] leading-snug font-extrabold sm:text-base">
        <button
          type="button"
          onClick={onOpen}
          className="text-left after:absolute after:inset-0 after:rounded-lg focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
        >
          {product.name}
        </button>
      </h3>
      {product.description && (
        <p className="line-clamp-2 hidden text-sm text-muted-foreground sm:block">{product.description}</p>
      )}
      <div className="mt-auto flex items-center justify-between gap-2">
        <span className="font-extrabold">{formatPesoShort(product.priceCents)}</span>
        <button
          type="button"
          onClick={onQuickAdd}
          disabled={soldOut}
          aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name}`}
          className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-colors duration-200 hover:bg-primary/90 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
        >
          <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
