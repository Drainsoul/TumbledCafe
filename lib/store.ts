/** Store details shown across the site. Moves to the store_settings table in M7. */
export const STORE = {
  name: "Tumbled Cafe",
  timeZone: "Asia/Manila",
  hoursLabel: "Open today · 7:00 AM – 9:00 PM",
} as const;

export const ORDER_MODES = [
  { id: "delivery", label: "Delivery" },
  { id: "pickup", label: "Pickup" },
  { id: "in-store", label: "In-store" },
] as const;

export type OrderMode = (typeof ORDER_MODES)[number]["id"];
