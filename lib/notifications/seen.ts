export type SeenMark = { id: string; createdAt: string };

/** The mark for "looked, and there was nothing": everything after it is new. */
export const EMPTY_MARK: SeenMark = { id: "", createdAt: "1970-01-01T00:00:00.000Z" };

const after = (a: SeenMark, b: SeenMark) => a.createdAt > b.createdAt || (a.createdAt === b.createdAt && a.id > b.id);

/**
 * Which notifications to toast: those newer than the last one this tab saw, oldest first.
 * With nothing seen yet (a fresh tab) it toasts nothing and just remembers the newest, so opening
 * a page never replays old notifications. An empty list remembers EMPTY_MARK, so the first one that
 * arrives later is toasted.
 */
export function newSince<T extends SeenMark>(latest: T[], seen: SeenMark | null): { fresh: T[]; seen: SeenMark | null } {
  const newest = latest.reduce<T | null>((best, n) => (!best || after(n, best) ? n : best), null);
  // An empty first look still leaves a mark, so a brand-new account's first notification is toasted.
  const mark = newest ? { id: newest.id, createdAt: newest.createdAt } : (seen ?? EMPTY_MARK);
  if (!seen) return { fresh: [], seen: mark };
  const fresh = latest.filter((n) => after(n, seen)).sort((a, b) => (after(a, b) ? 1 : -1));
  return { fresh, seen: fresh.length ? mark : seen };
}
