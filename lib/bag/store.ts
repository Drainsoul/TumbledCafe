"use client";

import { useSyncExternalStore } from "react";
import { bagReducer, bagTotals, parseStoredBag, readStoredBag, type BagAction, type BagLine, type BagLineInput } from "./bag";

/** Bag state shared by every component, saved to localStorage and kept in sync across tabs. */

const STORAGE_KEY = "tumbled.bag.v1";

type State = { lines: BagLine[]; open: boolean };

const SERVER_STATE: State = { lines: [], open: false };
let state: State | null = null;
const listeners = new Set<() => void>();

function current(): State {
  if (state === null) state = { lines: readStoredBag(() => localStorage.getItem(STORAGE_KEY)), open: false };
  return state;
}

function emit(next: State) {
  state = next;
  listeners.forEach((l) => l());
}

function dispatch(action: BagAction) {
  const lines = bagReducer(current().lines, action);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
  } catch {
    // Storage full or blocked: the bag still works for this visit.
  }
  emit({ ...current(), lines });
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) emit({ ...current(), lines: parseStoredBag(e.newValue) });
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useBag() {
  const snapshot = useSyncExternalStore(subscribe, current, () => SERVER_STATE);
  const totals = bagTotals(snapshot.lines);
  return {
    lines: snapshot.lines,
    open: snapshot.open,
    count: totals.count,
    subtotalCents: totals.subtotalCents,
    add: (line: BagLineInput) => dispatch({ type: "add", line }),
    setQty: (key: string, quantity: number) => dispatch({ type: "setQty", key, quantity }),
    remove: (key: string) => dispatch({ type: "remove", key }),
    clear: () => dispatch({ type: "clear" }),
    setOpen: (open: boolean) => {
      if (current().open !== open) emit({ ...current(), open });
    },
  };
}
