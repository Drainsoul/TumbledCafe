import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/lib/db";
import { staffShifts } from "@/lib/db/schema";
import { createUser } from "@/lib/services/users";
import { createTestDb, violatedConstraint } from "./helpers/db";

let db: Db;
let close: () => Promise<void>;
let userId: string;

beforeEach(async () => {
  ({ db, close } = await createTestDb());
  userId = (await createUser(db, { email: "r@t.test", password: "brew12345", fullName: "Rex", role: "rider" })).id;
});
afterEach(async () => {
  await close();
});

const shift = (start: string, end: string) =>
  db.insert(staffShifts).values({ userId, startsAt: new Date(start), endsAt: new Date(end) });

describe("staff_shifts", () => {
  it("stores a normal shift", async () => {
    expect(await violatedConstraint(shift("2026-12-05T23:00:00Z", "2026-12-06T07:00:00Z"))).toBeNull();
  });
  it("refuses a shift that ends before it starts", async () => {
    expect(await violatedConstraint(shift("2026-12-06T07:00:00Z", "2026-12-06T07:00:00Z"))).toBe("staff_shifts_ends_after_start");
  });
  it("refuses a 17-hour shift", async () => {
    expect(await violatedConstraint(shift("2026-12-06T00:00:00Z", "2026-12-06T17:00:00Z"))).toBe("staff_shifts_max_16h");
  });
});
