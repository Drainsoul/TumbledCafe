"use client";

import { useSyncExternalStore } from "react";
import type { OrderMode } from "@/lib/store";
import { parseOrderMode, parseTableSession, type TableSession } from "./session";

/**
 * How the visitor wants their order (Delivery / Pickup / In-store) and the table they scanned, if any.
 * Kept in localStorage and synced across tabs, like the bag. Checkout reads both to preselect choices.
 */

const MODE_KEY = "tumbled.mode.v1";
const TABLE_KEY = "tumbled.table.v1";

type Prefs = { mode: OrderMode; table: TableSession | null };

const SERVER_PREFS: Prefs = { mode: "pickup", table: null };
let prefs: Prefs | null = null;
const listeners = new Set<() => void>();

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Storage blocked: the choice still holds for this visit.
  }
}

function load(): Prefs {
  return { mode: parseOrderMode(read(MODE_KEY)), table: parseTableSession(read(TABLE_KEY), Date.now()) };
}

function current(): Prefs {
  if (prefs === null) prefs = load();
  return prefs;
}

function emit(next: Prefs) {
  prefs = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === MODE_KEY || e.key === TABLE_KEY) emit(load());
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useCheckoutPrefs() {
  const snapshot = useSyncExternalStore(subscribe, current, () => SERVER_PREFS);
  return {
    mode: snapshot.mode,
    table: snapshot.table,
    setMode: (mode: OrderMode) => {
      write(MODE_KEY, mode);
      emit({ ...current(), mode });
    },
    setTable: (table: TableSession) => {
      write(TABLE_KEY, JSON.stringify(table));
      write(MODE_KEY, "in-store");
      emit({ mode: "in-store", table });
    },
    clearTable: () => {
      write(TABLE_KEY, null);
      const mode = current().mode === "in-store" ? "pickup" : current().mode;
      write(MODE_KEY, mode);
      emit({ mode, table: null });
    },
  };
}
