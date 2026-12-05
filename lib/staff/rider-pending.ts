import type { RiderBoard, RiderCard } from "@/lib/services/riders";

export type RiderMove = "claim" | "release" | "pickUp" | "deliver" | "cancel";

const onTheWayFirst = (cards: RiderCard[]) =>
  [...cards].sort((a, b) => (a.status === b.status ? 0 : a.status === "out_for_delivery" ? -1 : 1));

/**
 * Lay in-flight taps over fetched data, so a refresh that left the server before the tap
 * committed can't put the card back where it was.
 */
export function applyRiderPending(board: RiderBoard, pending: Map<string, RiderMove>, viewerId: string): RiderBoard {
  if (pending.size === 0) return board;
  const claimable: RiderCard[] = [];
  const mine: RiderCard[] = [];
  const others: RiderCard[] = [];
  const all = [...board.claimable, ...board.mine, ...board.others];
  for (const card of all) {
    const move = pending.get(card.id);
    if (move === "deliver" || move === "cancel") continue;
    if (move === "claim") mine.push({ ...card, riderId: viewerId });
    else if (move === "release") claimable.push({ ...card, riderId: null, riderName: null });
    else if (move === "pickUp") mine.push({ ...card, status: "out_for_delivery" });
    else if (board.claimable.includes(card)) claimable.push(card);
    else if (board.mine.includes(card)) mine.push(card);
    else others.push(card);
  }
  return { ...board, claimable, mine: onTheWayFirst(mine), others };
}
