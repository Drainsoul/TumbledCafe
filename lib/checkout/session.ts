import { ORDER_MODES, type OrderMode } from "@/lib/store";

/** A table chosen by scanning its QR code. The server re-checks the token on every order. */
export type TableSession = { token: string; tableNumber: number; startedAt: number };

/** A table session lasts three hours on the device that scanned it. */
export const TABLE_SESSION_MS = 3 * 60 * 60 * 1000;

const TOKEN = /^[A-Za-z0-9_-]{16,64}$/;

export function parseTableSession(raw: string | null, nowMs: number): TableSession | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return null;
    const { token, tableNumber, startedAt } = data as Record<string, unknown>;
    if (typeof token !== "string" || !TOKEN.test(token)) return null;
    if (typeof tableNumber !== "number" || !Number.isInteger(tableNumber) || tableNumber < 1) return null;
    if (typeof startedAt !== "number" || startedAt > nowMs || nowMs - startedAt > TABLE_SESSION_MS) return null;
    return { token, tableNumber, startedAt };
  } catch {
    return null;
  }
}

export function parseOrderMode(raw: string | null): OrderMode {
  return ORDER_MODES.find((m) => m.id === raw)?.id ?? "pickup";
}
