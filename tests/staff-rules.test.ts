import { describe, expect, it } from "vitest";
import { assignableRoles, canManage } from "@/lib/staff/rules";

const person = (role: Parameters<typeof assignableRoles>[0], id = crypto.randomUUID()) => ({ id, role });

describe("assignableRoles", () => {
  it("lets managers give the counter, kitchen and rider roles", () => {
    expect(assignableRoles("manager")).toEqual(["cashier", "barista", "rider"]);
  });
  it("lets the owner also make managers", () => {
    expect(assignableRoles("owner")).toEqual(["cashier", "barista", "rider", "manager"]);
  });
  it("gives everyone else nothing", () => {
    for (const role of ["customer", "cashier", "barista", "rider"] as const) expect(assignableRoles(role)).toEqual([]);
  });
});

describe("canManage", () => {
  it("never lets anyone manage themselves", () => {
    const owner = person("owner");
    expect(canManage(owner, owner)).toBe(false);
  });
  it("keeps managers away from managers and the owner", () => {
    expect(canManage(person("manager"), person("manager"))).toBe(false);
    expect(canManage(person("manager"), person("owner"))).toBe(false);
    expect(canManage(person("manager"), person("rider"))).toBe(true);
  });
  it("lets the owner manage managers but not customers", () => {
    expect(canManage(person("owner"), person("manager"))).toBe(true);
    expect(canManage(person("owner"), person("customer"))).toBe(false);
  });
});
