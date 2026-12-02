import { describe, expect, it } from "vitest";
import { canSubscribe, channels } from "@/lib/realtime/channels";

const ana = { id: "6f1c2c5e-3b1a-4c1e-9a55-2f8d3f0e7a11", role: "customer" as const };
const jo = { id: "0b7d1e2a-8c44-4f0e-b1aa-9d3c5e6f7a22", role: "barista" as const };
const rider = { id: "1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", role: "rider" as const };
const owner = { id: "aa2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e5f", role: "owner" as const };
const noGuests = async () => false;
const tokenOk = async (t: string) => t === "abcdefghijklmnop1234";

describe("canSubscribe", () => {
  it("lets people hear only their own user channel", async () => {
    expect(await canSubscribe(channels.user(ana.id), ana, noGuests)).toBe(true);
    expect(await canSubscribe(channels.user(ana.id), jo, noGuests)).toBe(false);
    expect(await canSubscribe(channels.user(ana.id), null, noGuests)).toBe(false);
    expect(await canSubscribe("private-user-not-a-uuid", ana, noGuests)).toBe(false);
  });

  it("lets guests hear an order only with a valid private token", async () => {
    expect(await canSubscribe(channels.guestOrder("abcdefghijklmnop1234"), null, tokenOk)).toBe(true);
    expect(await canSubscribe(channels.guestOrder("wrongtoken-wrongtoken"), null, tokenOk)).toBe(false);
    expect(await canSubscribe("private-order-short", null, async () => true)).toBe(false);
  });

  it("limits staff channels by role", async () => {
    expect(await canSubscribe(channels.kitchen, jo, noGuests)).toBe(true);
    expect(await canSubscribe(channels.kitchen, ana, noGuests)).toBe(false);
    expect(await canSubscribe(channels.kitchen, null, noGuests)).toBe(false);
    expect(await canSubscribe(channels.pos, jo, noGuests)).toBe(false);
    expect(await canSubscribe(channels.riders, rider, noGuests)).toBe(true);
    expect(await canSubscribe(channels.riders, jo, noGuests)).toBe(false);
    expect(await canSubscribe(channels.pos, owner, noGuests)).toBe(true);
  });

  it("refuses unknown channels", async () => {
    expect(await canSubscribe("private-staff-secret", owner, noGuests)).toBe(false);
    expect(await canSubscribe("presence-anything", owner, noGuests)).toBe(false);
  });
});
