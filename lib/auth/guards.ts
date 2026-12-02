import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";
import { getDb } from "@/lib/db";
import { findUserById, type PublicUser } from "@/lib/services/users";
import { hasRole, type Role } from "./roles";

export class AuthorizationError extends Error {
  constructor(message = "You don't have permission to do that.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

/**
 * The signed-in user, re-read from the database on every call so a deactivated or re-assigned
 * account loses access immediately (the session cookie alone could be up to 7 days old).
 * Returns null for guests and for deactivated accounts.
 */
export async function getCurrentUser(): Promise<PublicUser | null> {
  // The session is per request. Mark it as such before Auth.js runs (it uses crypto), so
  // Cache Components never tries to prerender it. Callers render inside <Suspense>.
  await connection();
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  const user = await findUserById(getDb(), id);
  return user?.isActive ? user : null;
}

/** For pages: send guests to log in, then back to `returnTo`. */
export async function requireUserPage(returnTo: string): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) redirect(`/login?callbackUrl=${encodeURIComponent(returnTo)}`);
  return user;
}

/** For pages: guests log in; signed-in people without the role go home. */
export async function requireRolePage(roles: readonly Role[], returnTo: string): Promise<PublicUser> {
  const user = await requireUserPage(returnTo);
  if (!hasRole(user.role, roles)) redirect("/?denied=1");
  return user;
}

/** For server actions and route handlers: throws instead of redirecting. */
export async function requireRole(roles: readonly Role[]): Promise<PublicUser> {
  const user = await getCurrentUser();
  if (!user) throw new AuthorizationError("Please log in first.");
  if (!hasRole(user.role, roles)) throw new AuthorizationError();
  return user;
}
