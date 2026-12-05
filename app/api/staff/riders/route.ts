import { connection } from "next/server";
import { AuthorizationError, requireRole } from "@/lib/auth/guards";
import { RIDER_ROLES } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { listRiderBoard } from "@/lib/services/riders";

const NO_STORE = { "Cache-Control": "no-store" };

/** The rider screen's data. Rider roles only; never cached. */
export async function GET() {
  await connection();
  let user;
  try {
    user = await requireRole(RIDER_ROLES);
  } catch (error) {
    if (!(error instanceof AuthorizationError)) throw error;
    const signedOut = error.message === "Please log in first.";
    return Response.json({ error: error.message }, { status: signedOut ? 401 : 403, headers: NO_STORE });
  }
  return Response.json(await listRiderBoard(getDb(), { id: user.id, role: user.role }), { headers: NO_STORE });
}
