import type { Role } from "./roles";

export type DemoAccount = {
  email: string;
  fullName: string;
  role: Role;
  label: string;
  defaultRedirect: string;
};

/**
 * One seeded test account per role. Passwords come from SEED_DEMO_PASSWORD on the server and are
 * never exposed to client components.
 */
export const DEMO_ACCOUNTS: readonly DemoAccount[] = [
  { email: "customer@tumbled.test", fullName: "Demo Customer", role: "customer", label: "Customer", defaultRedirect: "/" },
  { email: "cashier@tumbled.test", fullName: "Demo Cashier", role: "cashier", label: "Cashier", defaultRedirect: "/staff/pos" },
  { email: "barista@tumbled.test", fullName: "Demo Barista", role: "barista", label: "Barista", defaultRedirect: "/staff/kitchen" },
  { email: "rider@tumbled.test", fullName: "Demo Rider", role: "rider", label: "Rider", defaultRedirect: "/staff/rider" },
  { email: "manager@tumbled.test", fullName: "Demo Manager", role: "manager", label: "Manager", defaultRedirect: "/admin" },
  { email: "owner@tumbled.test", fullName: "Demo Owner", role: "owner", label: "Owner", defaultRedirect: "/admin" },
];
