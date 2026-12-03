"use client";

import { useSyncExternalStore } from "react";
import { hoursLabel, usualHoursLabel, type SlotSettings } from "@/lib/slots";

const noSubscribe = () => () => {};

/**
 * "Open today · 7:00 AM – 9:00 PM", worked out in the browser from the store's settings, so the
 * prerendered page never bakes in a stale open/closed state. The server renders the usual hours.
 */
export function StoreHoursLabel({ settings }: { settings: SlotSettings }) {
  const label = useSyncExternalStore(
    noSubscribe,
    () => hoursLabel(settings, new Date()),
    () => usualHoursLabel(settings),
  );
  return <>{label}</>;
}
