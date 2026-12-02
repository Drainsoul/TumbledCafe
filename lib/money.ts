/** All money is stored as integer centavos (₱1 = 100). */

export const CENTAVOS_PER_PESO = 100;

/** Test credit every new customer account starts with: ₱10,000.00 */
export const SIGNUP_CREDIT_CENTS = 10_000 * CENTAVOS_PER_PESO;

const pesoFormatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** 1_000_000 -> "₱10,000.00" */
export function formatPeso(cents: number): string {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`Invalid centavo amount: ${cents}`);
  return pesoFormatter.format(cents / CENTAVOS_PER_PESO);
}

/** 16000 -> "₱160", 16050 -> "₱160.50" (for menus, where whole pesos are the norm) */
export function formatPesoShort(cents: number): string {
  const full = formatPeso(cents);
  return full.endsWith(".00") ? full.slice(0, -3) : full;
}

/**
 * Parse a peso amount typed by a person ("160", "1,250.5", "₱99.95") into centavos.
 * Returns null when the input is not a valid non-negative amount with at most 2 decimals.
 */
export function parsePesoToCents(input: string): number | null {
  const cleaned = input.trim().replace(/^₱\s*/, "").replaceAll(",", "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const [whole, fraction = ""] = cleaned.split(".");
  const cents = Number(whole) * CENTAVOS_PER_PESO + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** 16000 -> "160", 16050 -> "160.50": centavos as text for an editable price field. */
export function centsToPesoInput(cents: number): string {
  const whole = Math.trunc(cents / CENTAVOS_PER_PESO);
  const fraction = cents % CENTAVOS_PER_PESO;
  return fraction === 0 ? String(whole) : `${whole}.${String(fraction).padStart(2, "0")}`;
}
