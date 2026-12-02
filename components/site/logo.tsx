import Link from "next/link";
import { cn } from "@/lib/utils";

export function Logo({ className }: { className?: string }) {
  return (
    <Link
      href="/"
      className={cn(
        "inline-flex min-h-11 items-center font-heading text-2xl leading-none text-foreground no-underline md:text-[26px]",
        className,
      )}
    >
      Tumbled Cafe
    </Link>
  );
}
