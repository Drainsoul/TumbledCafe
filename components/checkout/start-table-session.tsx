"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useCheckoutPrefs } from "@/lib/checkout/store";

/** Saves the scanned table on this device, switches to In-store and opens the menu. */
export function StartTableSession({ token, tableNumber }: { token: string; tableNumber: number }) {
  const { setTable } = useCheckoutPrefs();
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    setTable({ token, tableNumber, startedAt: Date.now() });
    toast.success(`Ordering for Table ${tableNumber}`, { description: "Add items to your bag, then check out." });
    router.replace("/");
  }, [router, setTable, tableNumber, token]);

  return (
    <p role="status" className="text-muted-foreground">
      Setting up your table… If nothing happens, <Link href="/">open the menu</Link>.
    </p>
  );
}
