/** Every role in the app. Guests are visitors without an account, so they have no role. */
export const ROLES = ["customer", "cashier", "barista", "rider", "manager", "owner"] as const;
export type Role = (typeof ROLES)[number];

export const CUSTOMER_ROLES = ["customer"] as const satisfies readonly Role[];
export const STAFF_ROLES = ["cashier", "barista", "rider", "manager", "owner"] as const satisfies readonly Role[];
/** Who works the kitchen board: start, ready and staff cancel. */
export const KITCHEN_ROLES = ["barista", "cashier", "manager", "owner"] as const satisfies readonly Role[];
/** Who handles money at the counter: hand over, mark paid and the POS. */
export const CASH_ROLES = ["cashier", "manager", "owner"] as const satisfies readonly Role[];
/** Who does the delivery job: claim, pick up and deliver. Management can step in. */
export const RIDER_ROLES = ["rider", "manager", "owner"] as const satisfies readonly Role[];
export const MANAGEMENT_ROLES = ["manager", "owner"] as const satisfies readonly Role[];

export const ROLE_LABELS: Record<Role, string> = {
  customer: "Customer",
  cashier: "Cashier",
  barista: "Barista",
  rider: "Rider",
  manager: "Manager",
  owner: "Owner",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

export function hasRole(role: Role | null | undefined, allowed: readonly Role[]): boolean {
  return role != null && allowed.includes(role);
}

export const isStaff = (role: Role | null | undefined) => hasRole(role, STAFF_ROLES);
export const isManagement = (role: Role | null | undefined) => hasRole(role, MANAGEMENT_ROLES);

/** Which roles may open each protected area. Checked again on the server for every action. */
const AREA_RULES: { prefix: string; roles: readonly Role[] }[] = [
  { prefix: "/admin", roles: MANAGEMENT_ROLES },
  { prefix: "/staff", roles: STAFF_ROLES },
  { prefix: "/account", roles: ROLES },
  { prefix: "/orders", roles: CUSTOMER_ROLES },
  { prefix: "/wallet", roles: CUSTOMER_ROLES },
  { prefix: "/notifications", roles: ROLES },
];

export type RouteAccess = "allow" | "login" | "forbidden";

export function routeAccess(pathname: string, role: Role | null | undefined): RouteAccess {
  const rule = AREA_RULES.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!rule) return "allow";
  if (!role) return "login";
  return hasRole(role, rule.roles) ? "allow" : "forbidden";
}

/** Only same-site relative paths are allowed as post-login destinations. */
export function safeCallbackPath(value: unknown, fallback = "/"): string {
  if (typeof value !== "string") return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return fallback;
  return value;
}
