/** Fixed store details. Hours, slots and fees live in the store_settings table (lib/services/store.ts). */
export const STORE = {
  name: "Tumbled Cafe",
  timeZone: "Asia/Manila",
} as const;

export const ORDER_MODES = [
  { id: "delivery", label: "Delivery" },
  { id: "pickup", label: "Pickup" },
  { id: "in-store", label: "In-store" },
] as const;

export type OrderMode = (typeof ORDER_MODES)[number]["id"];
