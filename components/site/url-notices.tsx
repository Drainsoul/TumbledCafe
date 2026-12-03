"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { savedNotice } from "@/lib/inventory/display";

/** One-time messages passed through the URL after a redirect (?welcome=1, ?denied=1, ?saved=1). */
export function UrlNotices() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    const welcome = params.get("welcome") === "1";
    const denied = params.get("denied") === "1";
    const saved = params.get("saved") === "1";
    if (!welcome && !denied && !saved) return;
    if (saved) toast.success(savedNotice(pathname));
    if (welcome) toast.success("Your account is ready.", { description: "₱10,000 of test credit is in your wallet." });
    if (denied) toast.error("That page isn't available for your account.", { description: "You've been brought back to the menu." });
    const next = new URLSearchParams(params);
    next.delete("welcome");
    next.delete("denied");
    next.delete("saved");
    router.replace(next.size ? `${pathname}?${next}` : pathname, { scroll: false });
  }, [params, pathname, router]);

  return null;
}
