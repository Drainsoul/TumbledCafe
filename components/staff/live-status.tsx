import { RefreshCw, Wifi, WifiOff } from "lucide-react";
import type { LiveMode } from "@/lib/realtime/use-live-refresh";
import { cn } from "@/lib/utils";

const COPY: Record<LiveMode, { label: string; icon: typeof Wifi; className: string }> = {
  live: { label: "Live", icon: Wifi, className: "bg-success-soft text-success" },
  polling: { label: "", icon: RefreshCw, className: "bg-muted text-muted-foreground" },
  reconnecting: { label: "Reconnecting…", icon: WifiOff, className: "bg-warning-soft text-warning" },
};

/** How fresh the screen is: live over Pusher, polling without it, or reconnecting. */
export function LiveStatus({ mode, pollSeconds }: { mode: LiveMode; pollSeconds: number }) {
  const { label, icon: Icon, className } = COPY[mode];
  return (
    <p className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold", className)} role="status">
      <Icon className="size-4" aria-hidden="true" />
      {label || `Updating every ${pollSeconds} s`}
    </p>
  );
}
