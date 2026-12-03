import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { orders } from "@/lib/db/schema";
import {
  addNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationSummary,
} from "@/lib/services/notifications";
import { createUser } from "@/lib/services/users";
import { createTestDb } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let cara: string;
let ben: string;
let orderId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  cara = (await createUser(db, { email: "cara@t.test", password: "brew12345", fullName: "Cara" })).id;
  ben = (await createUser(db, { email: "ben@t.test", password: "brew12345", fullName: "Ben" })).id;
  const [order] = await db
    .insert(orders)
    .values({
      code: "TC-AB12",
      customerId: cara,
      channel: "online",
      fulfillment: "scheduled_pickup",
      subtotalCents: 1000,
      totalCents: 1000,
      paymentMethod: "wallet",
      paymentStatus: "paid",
      clientRequestId: crypto.randomUUID(),
    })
    .returning();
  orderId = order.id;
});
afterEach(async () => {
  await close();
});

async function seed() {
  for (const title of ["First", "Second", "Third"]) {
    await addNotification(db, { userId: cara, orderId, kind: "status", title, body: `${title} body` });
    await new Promise((r) => setTimeout(r, 5));
  }
  await addNotification(db, { userId: ben, orderId: null, kind: "paid", title: "Ben's", body: "b" });
}

describe("notifications", () => {
  it("summarises unread notifications newest first, with the order code", async () => {
    await seed();
    const summary = await notificationSummary(db, cara);
    expect(summary.unread).toBe(3);
    expect(summary.latest.map((n) => n.title)).toEqual(["Third", "Second", "First"]);
    expect(summary.latest[0]).toMatchObject({ orderCode: "TC-AB12", kind: "status", body: "Third body", readAt: null });
  });

  it("only lets the owner mark a notification read", async () => {
    await seed();
    const [first] = await listNotifications(db, cara);
    await markNotificationRead(db, ben, first.id);
    expect((await notificationSummary(db, cara)).unread).toBe(3);
    await markNotificationRead(db, cara, first.id);
    expect((await notificationSummary(db, cara)).unread).toBe(2);
  });

  it("marks everything read for one account only", async () => {
    await seed();
    expect(await markAllNotificationsRead(db, cara)).toBe(3);
    expect((await notificationSummary(db, cara)).unread).toBe(0);
    expect((await notificationSummary(db, ben)).unread).toBe(1);
  });

  it("respects the list limit", async () => {
    await seed();
    expect(await listNotifications(db, cara, 2)).toHaveLength(2);
    expect((await listNotifications(db, ben))[0].orderCode).toBeNull();
  });
});
