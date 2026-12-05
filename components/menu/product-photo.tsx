import Image from "next/image";
import { Coffee } from "lucide-react";
import { imageUrl } from "@/lib/storage/images";
import { cn } from "@/lib/utils";

/** A 4:3 product photo with its space reserved (no layout shift), or a quiet placeholder. */
export function ProductPhoto({
  imageKey,
  name,
  sizes,
  eager = false,
  className,
  imgClassName,
}: {
  imageKey: string | null;
  name: string;
  sizes: string;
  /** Top-of-menu cards only: load at once with high priority. */
  eager?: boolean;
  className?: string;
  imgClassName?: string;
}) {
  const src = imageUrl(imageKey);
  return (
    <div className={cn("relative aspect-[4/3] overflow-hidden rounded-md bg-muted", className)}>
      {src ? (
        <Image
          src={src}
          alt={name}
          fill
          sizes={sizes}
          className={cn("object-cover object-center", imgClassName)}
          {...(eager ? { loading: "eager" as const, fetchPriority: "high" as const } : {})}
        />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground/70" aria-hidden="true">
          <Coffee className="size-8" />
        </span>
      )}
    </div>
  );
}
