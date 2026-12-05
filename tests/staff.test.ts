import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { orderStatusEvents, orders, users, walletTransactions } from "@/lib/db/schema";
import { claimDelivery, pickUpDelivery } from "@/lib/services/delivery";
import { createStaff, getStaffMember, listStaff, setStaffActive, setStaffPassword, updateStaff } from "@/lib/services/staff";
import { verifyCredentials } from "@/lib/services/users";
import { STAFF_MESSAGES } from "@/lib/staff/rules";
import { setupCafe, type Cafe } from "./helpers/cafe";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cafe: Cafe;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cafe = await setupCafe(db);
});
afterEach(async () => {
  await close();
});

const userRow = async (id: string) => (await db.select().from(users).where(eq(users.id, id)))[0];
const orderRow = async (id: string) => (await db.select().from(orders).where(eq(orders.id, id)))[0];
const newRider = { fullName: "Ria Rider", email: "Ria@T.test", role: "rider" as const, password: "pedal12345" };

describe("createStaff", () => {
  it("creates staff with no credit", async () => {
    const result = await createStaff(db, newRider, cafe.manager);
    expect(result).toMatchObject({ ok: true, user: { fullName: "Ria Rider", email: "ria@t.test", role: "rider", isActive: true }, changes: [] });
    const id = result.ok ? result.user.id : "";
    expect((await userRow(id)).walletBalanceCents).toBe(0);
    expect(await db.select().from(walletTransactions).where(eq(walletTransactions.userId, id))).toEqual([]);
    expect((await verifyCredentials(db, "ria@t.test", "pedal12345"))?.id).toBe(id);
  });

  it("refuses an email that's taken, even by a customer", async () => {
    expect(await createStaff(db, { ...newRider, email: "cara@t.test" }, cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.emailTaken, field: "email" });
  });

  it("doesn't let a manager create a manager", async () => {
    expect(await createStaff(db, { ...newRider, role: "manager" }, cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.role, field: "role" });
  });

  it("lets the owner create a manager", async () => {
    expect((await createStaff(db, { ...newRider, role: "manager" }, cafe.owner)).ok).toBe(true);
  });
});

describe("managing staff", () => {
  it("doesn't let a manager touch a manager or the owner", async () => {
    const otherManager = await createStaff(db, { ...newRider, role: "manager" }, cafe.owner);
    const targets = [cafe.owner.id, otherManager.ok ? otherManager.user.id : ""];
    for (const id of targets) {
      const before = await userRow(id);
      expect(await updateStaff(db, id, { fullName: "Hacked", role: "cashier" }, cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.notAllowed });
      expect(await setStaffPassword(db, id, "hacked12345", cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.notAllowed });
      expect(await setStaffActive(db, id, false, cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.notAllowed });
      expect(await userRow(id)).toEqual(before);
    }
  });

  it("doesn't let anyone change themselves", async () => {
    expect(await setStaffActive(db, cafe.manager.id, false, cafe.manager)).toEqual({ ok: false, message: STAFF_MESSAGES.self });
    expect(await updateStaff(db, cafe.owner.id, { fullName: "Olly", role: "cashier" }, cafe.owner)).toEqual({ ok: false, message: STAFF_MESSAGES.self });
  });

  it("refuses a role the actor can't give", async () => {
    expect(await updateStaff(db, cafe.cashier.id, { fullName: "Cy Cashier", role: "manager" }, cafe.manager)).toEqual({
      ok: false,
      message: STAFF_MESSAGES.role,
      field: "role",
    });
  });

  it("lets the owner promote a cashier to manager", async () => {
    const result = await updateStaff(db, cafe.cashier.id, { fullName: "Cy Boss", role: "manager" }, cafe.owner);
    expect(result).toMatchObject({ ok: true, user: { fullName: "Cy Boss", role: "manager" } });
  });

  it("sets a new password they can log in with", async () => {
    expect((await setStaffPassword(db, cafe.barista.id, "fresh-beans-9", cafe.manager)).ok).toBe(true);
    expect(await verifyCredentials(db, "barista@t.test", "brew12345")).toBeNull();
    expect((await verifyCredentials(db, "barista@t.test", "fresh-beans-9"))?.id).toBe(cafe.barista.id);
  });

  it("deactivated staff can't log in, and reactivating restores them", async () => {
    expect((await setStaffActive(db, cafe.barista.id, false, cafe.manager)).ok).toBe(true);
    expect(await verifyCredentials(db, "barista@t.test", "brew12345")).toBeNull();
    expect((await setStaffActive(db, cafe.barista.id, true, cafe.manager)).ok).toBe(true);
    expect((await verifyCredentials(db, "barista@t.test", "brew12345"))?.id).toBe(cafe.barista.id);
  });

  it("doesn't treat customers as staff", async () => {
    expect(await setStaffActive(db, cafe.cara.id, false, cafe.owner)).toEqual({ ok: false, message: STAFF_MESSAGES.missing });
    expect(await updateStaff(db, crypto.randomUUID(), { fullName: "X Y", role: "rider" }, cafe.owner)).toEqual({ ok: false, message: STAFF_MESSAGES.missing });
  });

  it("gets one staff member, never a customer", async () => {
    expect(await getStaffMember(db, cafe.barista.id)).toMatchObject({ id: cafe.barista.id, fullName: "Bea Barista", role: "barista", isActive: true });
    expect(await getStaffMember(db, cafe.cara.id)).toBeNull();
    expect(await getStaffMember(db, crypto.randomUUID())).toBeNull();
  });

  it("lists staff only, hiding deactivated ones unless asked", async () => {
    await setStaffActive(db, cafe.barista.id, false, cafe.manager);
    const active = await listStaff(db, { includeInactive: false });
    expect(active.map((s) => s.email)).not.toContain("barista@t.test");
    expect(active.map((s) => s.email)).not.toContain("cara@t.test");
    expect((await listStaff(db, { includeInactive: true })).map((s) => s.email)).toContain("barista@t.test");
  });
});

describe("riders holding deliveries", () => {
  it("deactivating a rider releases their claimed ready orders", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const result = await setStaffActive(db, cafe.rider.id, false, cafe.manager);
    expect(result).toMatchObject({ ok: true, changes: [{ orderId: order.id, fulfillment: "delivery" }] });
    expect(result.ok && result.changes).toHaveLength(1);
    const after = await orderRow(order.id);
    expect([after.status, after.riderId, after.claimedAt]).toEqual(["ready", null, null]);
    const released = (await db.select().from(orderStatusEvents).where(eq(orderStatusEvents.orderId, order.id))).filter((e) => e.note === "released");
    expect(released.map((e) => e.byUserId)).toEqual([cafe.manager.id]);
  });

  it("moving a rider to cashier releases them too", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    const result = await updateStaff(db, cafe.rider.id, { fullName: "Rex Rider", role: "cashier" }, cafe.manager);
    expect(result).toMatchObject({ ok: true, user: { role: "cashier" } });
    expect(result.ok && result.changes).toHaveLength(1);
    expect((await orderRow(order.id)).riderId).toBeNull();
  });

  it("a rider with a delivery on the way can't be deactivated or moved", async () => {
    const order = await cafe.readyDeliveryOrder();
    await claimDelivery(db, { orderId: order.id }, cafe.rider);
    await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    const message = "Rex has 1 delivery on the way. Mark it delivered or cancel it first.";
    expect(await setStaffActive(db, cafe.rider.id, false, cafe.manager)).toEqual({ ok: false, message });
    expect(await updateStaff(db, cafe.rider.id, { fullName: "Rex Rider", role: "cashier" }, cafe.manager)).toEqual({ ok: false, message });
    const rider = await userRow(cafe.rider.id);
    expect([rider.isActive, rider.role]).toEqual([true, "rider"]);
    expect((await orderRow(order.id)).riderId).toBe(cafe.rider.id);
  });

  it("names two deliveries on the way in the plural", async () => {
    for (let i = 0; i < 2; i++) {
      const order = await cafe.readyDeliveryOrder();
      await claimDelivery(db, { orderId: order.id }, cafe.rider);
      await pickUpDelivery(db, { orderId: order.id }, cafe.rider);
    }
    expect(await setStaffActive(db, cafe.rider.id, false, cafe.manager)).toEqual({
      ok: false,
      message: "Rex has 2 deliveries on the way. Mark them delivered or cancel them first.",
    });
  });
});
