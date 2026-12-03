/** "4:12" for a time left in ms, rounded up to the second, so "0:00" only once it has run out. */
export function formatCountdown(msLeft: number): string {
  const seconds = Math.max(0, Math.ceil(msLeft / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

export type LivePayCode = { code: string; expiresAt: string };

/**
 * After a page refresh, the server's live code is the truth (a used or expired code is gone),
 * unless the refresh started before a newer code was made on this page.
 */
export function reconcilePayCode(local: LivePayCode | null, server: LivePayCode | null): LivePayCode | null {
  if (local && server && Date.parse(server.expiresAt) < Date.parse(local.expiresAt)) return local;
  return server;
}
