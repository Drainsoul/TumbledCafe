import { connection } from "next/server";
import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { CASH_ROLES, KITCHEN_ROLES, hasRole } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listKitchenOrders } from "@/lib/services/queue";
import { getStoreSettings } from "@/lib/services/store";

const NO_STORE = { "Cache-Control": "no-store" };

/** The kitchen board's data. Kitchen roles only; never cached. */
export async function GET() {
  await connection();
  let user;
  try {
    user = await requireRole(KITCHEN_ROLES);
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    const signedOut = error.message === "Please log in first.";
    return Response.json({ error: error.message }, { status: signedOut ? 401 : 403, headers: NO_STORE });
  }
  const db = getDb();
  const orders = await listKitchenOrders(db, await getStoreSettings(db));
  return Response.json(
    { now: new Date().toISOString(), orders, viewer: { canHandOver: hasRole(user.role, CASH_ROLES) } },
    { headers: NO_STORE },
  );
}
