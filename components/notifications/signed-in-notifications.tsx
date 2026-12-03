import { getCurrentUser } from "@/lib/auth/guards";
import { NotificationSync } from "./notification-sync";

/**
 * Reads the session, so render it inside <Suspense> (Cache Components can't prerender it).
 * Guests get nothing; signed-in people get the page's one notification feed.
 */
export async function SignedInNotifications() {
  const user = await getCurrentUser();
  return user ? <NotificationSync userId={user.id} /> : null;
}
