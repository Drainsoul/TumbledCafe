import { randomInt } from "node:crypto";
import { randomToken } from "@/lib/services/store";

/** No 0/O, 1/I/L: easy to read out at the counter. */
const CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

/** A short order code like "TC-4F7K". Not secret: guests track orders by `newGuestToken`. */
export function newOrderCode(): string {
  let code = "TC-";
  for (let i = 0; i < 4; i++) code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  return code;
}

/** The private part of a guest's tracking link: 32 URL-safe random characters (~190 bits). */
export function newGuestToken(): string {
  return randomToken(32);
}
