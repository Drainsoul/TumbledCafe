"use client";

import { Plus } from "lucide-react";
import { formatPesoShort } from "@/lib/money";
import type { MenuProduct } from "@/lib/services/catalog";
import { cn } from "@/lib/utils";
import { ProductPhoto } from "./product-photo";

const THUMB_SIZES = "96px";
const FEATURE_SIZES = "(min-width: 1024px) 280px, 50vw";

/**
 * Editorial open showcase tile for featured house signatures: flush 4:3 photograph directly on
 * the page canvas, no outer card box or drop shadow, quiet title and price underneath.
 */
export function FeaturedProductTile({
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
        "group relative flex flex-col gap-2.5 has-[h3_button:focus-visible]:rounded-md has-[h3_button:focus-visible]:outline-2 has-[h3_button:focus-visible]:outline-offset-4 has-[h3_button:focus-visible]:outline-ring",
        soldOut && "opacity-70",
      )}
    >
      <div className="relative">
        <ProductPhoto
          imageKey={product.imageKey}
          name={product.name}
          sizes={FEATURE_SIZES}
          eager={eager}
          className="aspect-[4/3] rounded-md"
          imgClassName="motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover:scale-[1.02]"
        />
        <button
          type="button"
          onClick={onQuickAdd}
          disabled={soldOut}
          aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name}`}
          className="absolute right-2.5 bottom-2.5 z-10 flex size-9 cursor-pointer items-center justify-center rounded-md border border-border/80 bg-card/95 text-foreground shadow-card backdrop-blur-xs after:absolute after:-inset-1.5 motion-safe:transition-[transform,background-color,color,border-color] duration-150 hover:border-primary hover:bg-primary hover:text-primary-foreground motion-safe:active:scale-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
        >
          <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>
      <div className="flex flex-col gap-0.5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-[15px] leading-snug font-semibold tracking-tight text-foreground group-hover:text-primary motion-safe:transition-colors">
            <button
              type="button"
              onClick={onOpen}
              className="text-left after:absolute after:inset-0 focus-visible:outline-none"
            >
              {product.name}
            </button>
          </h3>
          <span className="shrink-0 text-sm font-semibold text-foreground tabular-nums">
            {formatPesoShort(product.priceCents)}
          </span>
        </div>
        {product.description && (
          <p className="line-clamp-1 text-[13px] text-muted-foreground">{product.description}</p>
        )}
      </div>
    </article>
  );
}

/**
 * Architectural 2-column cafe menu row: readable title, description and price on the left,
 * compact square thumbnail with an understated + button on the right, separated by a 1px rule.
 */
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
        "group relative flex items-start justify-between gap-4 border-b border-border py-4 has-[h3_button:focus-visible]:rounded-md has-[h3_button:focus-visible]:outline-2 has-[h3_button:focus-visible]:outline-offset-4 has-[h3_button:focus-visible]:outline-ring",
        soldOut && "opacity-65",
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1 pr-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-[15px] leading-snug font-semibold tracking-tight text-foreground group-hover:text-primary motion-safe:transition-colors">
            <button
              type="button"
              onClick={onOpen}
              className="text-left after:absolute after:inset-0 focus-visible:outline-none"
            >
              {product.name}
            </button>
          </h3>
          {soldOut ? (
            <span className="rounded-xs bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              Sold out
            </span>
          ) : product.isPopular ? (
            <span className="rounded-xs bg-secondary px-1.5 py-0.5 text-[11px] font-semibold text-secondary-foreground">
              Popular
            </span>
          ) : null}
        </div>
        {product.description && (
          <p className="line-clamp-2 text-[13.5px] leading-relaxed text-muted-foreground">{product.description}</p>
        )}
        <span className="mt-1 text-sm font-semibold text-foreground tabular-nums">
          {formatPesoShort(product.priceCents)}
        </span>
      </div>

      <div className="relative shrink-0">
        {product.imageKey ? (
          <ProductPhoto
            imageKey={product.imageKey}
            name={product.name}
            sizes={THUMB_SIZES}
            eager={eager}
            className="size-[88px] aspect-square rounded-md sm:size-24"
            imgClassName="motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-out motion-safe:group-hover:scale-[1.03]"
          />
        ) : (
          <div className="h-11 w-11" aria-hidden="true" />
        )}
        <button
          type="button"
          onClick={onQuickAdd}
          disabled={soldOut}
          aria-label={soldOut ? `${product.name} is sold out` : `Add ${product.name}`}
          className="absolute right-1.5 bottom-1.5 z-10 flex size-8 cursor-pointer items-center justify-center rounded-md border border-border bg-card text-foreground shadow-card after:absolute after:-inset-1.5 motion-safe:transition-[transform,background-color,color,border-color] duration-150 hover:border-primary hover:bg-primary hover:text-primary-foreground motion-safe:active:scale-95 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
        >
          <Plus className="size-4" strokeWidth={2.25} aria-hidden="true" />
        </button>
      </div>
    </article>
  );
}
