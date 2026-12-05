import { describe, expect, it } from "vitest";
import { isManagement, isStaff, routeAccess, safeCallbackPath } from "@/lib/auth/roles";

describe("roles", () => {
  it("groups staff and management roles", () => {
    expect(isStaff("customer")).toBe(false);
    expect(isStaff("barista")).toBe(true);
    expect(isStaff("owner")).toBe(true);
    expect(isManagement("cashier")).toBe(false);
    expect(isManagement("manager")).toBe(true);
    expect(isManagement(null)).toBe(false);
  });

  it("lets anyone open public pages", () => {
    expect(routeAccess("/", null)).toBe("allow");
    expect(routeAccess("/login", null)).toBe("allow");
    expect(routeAccess("/administrator-notes", null)).toBe("allow");
  });

  it("sends guests to log in for account areas", () => {
    expect(routeAccess("/account", null)).toBe("login");
    expect(routeAccess("/notifications", null)).toBe("login");
    expect(routeAccess("/notifications", "customer")).toBe("allow");
    expect(routeAccess("/notifications", "barista")).toBe("allow");
    expect(routeAccess("/wallet", undefined)).toBe("login");
    expect(routeAccess("/staff/kitchen", null)).toBe("login");
  });

  it("keeps customers out of staff and admin areas", () => {
    expect(routeAccess("/account", "customer")).toBe("allow");
    expect(routeAccess("/staff", "customer")).toBe("forbidden");
    expect(routeAccess("/admin/products", "customer")).toBe("forbidden");
  });

  it("keeps non-management staff out of admin and all staff out of customer wallet/orders", () => {
    expect(routeAccess("/staff/pos", "cashier")).toBe("allow");
    expect(routeAccess("/admin", "cashier")).toBe("forbidden");
    expect(routeAccess("/admin", "rider")).toBe("forbidden");
    expect(routeAccess("/admin/staff", "manager")).toBe("allow");
    expect(routeAccess("/admin/staff", "owner")).toBe("allow");
    expect(routeAccess("/wallet", "customer")).toBe("allow");
    expect(routeAccess("/orders", "customer")).toBe("allow");
    expect(routeAccess("/wallet", "cashier")).toBe("forbidden");
    expect(routeAccess("/wallet", "manager")).toBe("forbidden");
    expect(routeAccess("/wallet", "owner")).toBe("forbidden");
    expect(routeAccess("/orders", "barista")).toBe("forbidden");
  });

  it("only allows same-site callback paths", () => {
    expect(safeCallbackPath("/orders")).toBe("/orders");
    expect(safeCallbackPath("https://evil.example")).toBe("/");
    expect(safeCallbackPath("//evil.example")).toBe("/");
    expect(safeCallbackPath("/\\evil.example")).toBe("/");
    expect(safeCallbackPath(undefined, "/account")).toBe("/account");
  });
});
