export type SeenMark = { id: string; createdAt: string };

const after = (a: SeenMark, b: SeenMark) => a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/**
 * Which notifications to toast: those newer than the last one this tab saw, oldest first.
 * With nothing seen yet (a fresh tab) it toasts nothing and just remembers the newest, so opening
 * a page never replays old notifications.
 */
export function newSince<T extends SeenMark>(latest: T[], seen: SeenMark | null): { fresh: T[]; seen: SeenMark | null } {
  const newest = latest.reduce<T | null>((best, n) => (!best || after(n, best) ? n : best), null);
  const mark = newest ? { id: newest.id, createdAt: newest.createdAt } : seen;
  if (!seen) return { fresh: [], seen: mark };
  const fresh = latest.filter((n) => after(n, seen)).sort((a, b) => (after(a, b) ? 1 : -1));
  return { fresh, seen: fresh.length ? mark : seen };
}
