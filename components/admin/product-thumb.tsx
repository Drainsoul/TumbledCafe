import Image from "next/image";
import { ImageIcon } from "lucide-react";
import { imageUrl } from "@/lib/storage/images";
import { cn } from "@/lib/utils";

/** A square product photo, or a quiet placeholder when there is none yet. */
export function ProductThumb({ imageKey, name, size = 56, className }: { imageKey: string | null; name: string; size?: number; className?: string }) {
  const src = imageUrl(imageKey);
  return (
    <div
      className={cn("relative shrink-0 overflow-hidden rounded-md bg-muted", className)}
      style={{ width: size, height: size }}
    >
      {src ? (
        <Image src={src} alt={name} fill sizes={`${size}px`} className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground" aria-hidden="true">
          <ImageIcon className="size-5" />
        </span>
      )}
    </div>
  );
}
