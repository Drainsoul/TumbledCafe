import type { Role } from "./roles";

export type NavIconKey = "menu" | "orders" | "wallet" | "pos" | "kitchen" | "rider" | "staff" | "admin";

export type NavItem = {
  href: string;
  label: string;
  icon: NavIconKey;
};

export const CUSTOMER_NAV: readonly NavItem[] = [
  { href: "/", label: "Menu", icon: "menu" },
  { href: "/orders", label: "Orders", icon: "orders" },
  { href: "/wallet", label: "Wallet", icon: "wallet" },
];

/** Role-specific navigation: staff only see their work areas, never customer Menu/Orders/Wallet. */
export function navItemsForRole(role: Role | null | undefined): readonly NavItem[] {
  switch (role) {
    case "cashier":
      return [
        { href: "/staff/pos", label: "POS", icon: "pos" },
        { href: "/staff/kitchen", label: "Kitchen", icon: "kitchen" },
        { href: "/staff", label: "Shifts", icon: "staff" },
      ];
    case "barista":
      return [
        { href: "/staff/kitchen", label: "Kitchen", icon: "kitchen" },
        { href: "/staff", label: "Shifts", icon: "staff" },
      ];
    case "rider":
      return [
        { href: "/staff/rider", label: "Deliveries", icon: "rider" },
        { href: "/staff", label: "Shifts", icon: "staff" },
      ];
    case "manager":
    case "owner":
      return [
        { href: "/admin", label: "Admin", icon: "admin" },
        { href: "/staff/pos", label: "POS", icon: "pos" },
        { href: "/staff/kitchen", label: "Kitchen", icon: "kitchen" },
        { href: "/staff/rider", label: "Deliveries", icon: "rider" },
      ];
    default:
      return CUSTOMER_NAV;
  }
}

export function homeHrefForRole(role: Role | null | undefined): string {
  switch (role) {
    case "cashier":
      return "/staff/pos";
    case "barista":
      return "/staff/kitchen";
    case "rider":
      return "/staff/rider";
    case "manager":
    case "owner":
      return "/admin";
    default:
      return "/";
  }
}
