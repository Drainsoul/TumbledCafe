"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { useBag } from "@/lib/bag/store";

/** After checkout redirects here with ?placed=1: empty the bag once, confirm, and tidy the URL. */
export function ClearBagOnPlaced() {
  return (
    <Suspense fallback={null}>
      <ClearBag />
    </Suspense>
  );
}

function ClearBag() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useRouter();
  const { clear } = useBag();
  const done = useRef(false);
  const placed = params.get("placed") === "1";

  useEffect(() => {
    if (!placed || done.current) return;
    done.current = true;
    clear();
    toast.success("Order placed.", { description: "We'll start on it shortly." });
    router.replace(pathname, { scroll: false });
  }, [placed, clear, pathname, router]);

  return null;
}
