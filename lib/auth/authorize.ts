import "server-only";
import { AuthorizationError, requireRole } from "./guards";
import type { Role } from "./roles";
import type { PublicUser } from "@/lib/services/users";

/** For server actions that return messages instead of throwing: the user, or the refusal to show. */
export async function authorizeAction(roles: readonly Role[]): Promise<{ user: PublicUser; denied?: undefined } | { user?: undefined; denied: string }> {
  try {
    return { user: await requireRole(roles) };
  } catch (error) {
    if (error instanceof AuthorizationError) return { denied: error.message };
    throw error;
  }
}
