"use client";

import { memo } from "react";
import { LoaderCircle, MapPin, MessageSquareText, Phone } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RiderCard as RiderCardData } from "@/lib/services/riders";
import { formatClock, zonedParts } from "@/lib/slots";
import { STORE } from "@/lib/store";

export type RiderAction = "claim" | "release" | "pickUp" | "deliver" | "cancel";
export type RiderCardRole = "claimable" | "mine" | "others";

function minutesSince(iso: string | null, now: number): string | null {
  if (!iso) return null;
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function timeLine(card: RiderCardData, now: number): { text: string; dateTime: string } | null {
  if (card.status === "out_for_delivery" && card.leftAt) {
    return { text: `Left ${formatClock(zonedParts(new Date(card.leftAt), STORE.timeZone).minutes)}`, dateTime: card.leftAt };
  }
  const ready = minutesSince(card.readyAt, now);
  return ready && card.readyAt ? { text: `Ready ${ready}`, dateTime: card.readyAt } : null;
}

/** The buttons a card offers, main action first. Riders never see another rider's card. */
function actionsFor(card: RiderCardData, role: RiderCardRole, canManage: boolean): { action: RiderAction; label: string; main: boolean }[] {
  if (role === "claimable") return [{ action: "claim", label: "Claim", main: true }];
  const onTheWay = card.status === "out_for_delivery";
  if (role === "mine") {
    return onTheWay
      ? [{ action: "deliver", label: "Delivered", main: true }, ...(canManage ? [{ action: "cancel" as const, label: "Cancel delivery", main: false }] : [])]
      : [
          { action: "pickUp", label: "Picked up", main: true },
          { action: "release", label: "Release", main: false },
        ];
  }
  return onTheWay
    ? [
        { action: "deliver", label: "Mark delivered", main: false },
        { action: "cancel", label: "Cancel delivery", main: false },
      ]
    : [{ action: "release", label: "Release", main: false }];
}

/** One delivery on the rider screen. Memoised: a refresh only re-renders cards whose data changed. */
export const RiderCard = memo(function RiderCard({
  card,
  role,
  now,
  canManage,
  busy,
  onAction,
}: {
  card: RiderCardData;
  role: RiderCardRole;
  now: number;
  canManage: boolean;
  busy: boolean;
  onAction: (card: RiderCardData, action: RiderAction) => void;
}) {
  const headingId = `delivery-${card.id}`;
  const time = timeLine(card, now);
  const actions = actionsFor(card, role, canManage);
  const main = actions.find((a) => a.main);
  const secondary = actions.filter((a) => !a.main);

  return (
    <article
      id={`delivery-card-${card.id}`}
      aria-labelledby={headingId}
      tabIndex={-1}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4 shadow-card outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 id={headingId} className="text-2xl font-extrabold tabular-nums tracking-wide">
          {card.code}
        </h3>
        <span className="rounded-full bg-secondary px-2.5 py-0.5 text-sm font-bold text-secondary-foreground">
          {card.status === "out_for_delivery" ? "On the way" : "Ready"}
        </span>
        {time && (
          <span className="ml-auto text-sm font-semibold tabular-nums text-muted-foreground">
            <time dateTime={time.dateTime}>{time.text}</time>
          </span>
        )}
      </header>

      <div className="flex flex-col gap-1 text-[15px]">
        <p className="font-bold">{card.displayName}</p>
        <p className="flex gap-2">
          <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>{card.detail ? card.detail.address : card.addressLine}</span>
        </p>
        {role === "others" && card.riderName && <p className="text-sm font-bold text-muted-foreground">Held by {card.riderName}</p>}
      </div>

      {card.detail?.contactPhone && (
        <a
          href={`tel:${card.detail.contactPhone.replace(/[^\d+]/g, "")}`}
          className="inline-flex h-11 w-fit items-center gap-2 rounded-full border border-input bg-card px-4 text-sm font-bold no-underline transition-colors duration-200 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          <Phone className="size-4" aria-hidden="true" />
          Call {card.detail.contactPhone}
        </a>
      )}

      <ul className="flex flex-col gap-1.5 text-[15px]">
        {card.items.map((item, i) => (
          <li key={i}>
            <span className="font-extrabold tabular-nums">{item.quantity}×</span> {item.name}
            {item.optionSummary && <span className="block text-sm text-muted-foreground">{item.optionSummary}</span>}
          </li>
        ))}
      </ul>

      {card.detail?.notes && (
        <p className="flex gap-2 rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">
          <MessageSquareText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>
            <span className="font-bold">Note: </span>
            {card.detail.notes}
          </span>
        </p>
      )}

      {(main || secondary.length > 0) && (
        <footer className="flex flex-col gap-2">
          {main && (
            <Button size="lg" className="w-full" disabled={busy} aria-busy={busy} onClick={() => onAction(card, main.action)}>
              {busy && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              {main.label}
              <span className="visually-hidden"> {card.code}</span>
            </Button>
          )}
          {secondary.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {secondary.map((a) => (
                <Button
                  key={a.action}
                  variant={a.action === "cancel" ? "ghost" : "outline"}
                  size="sm"
                  disabled={busy}
                  aria-busy={!main && busy ? true : undefined}
                  onClick={() => onAction(card, a.action)}
                >
                  {a.label}
                  <span className="visually-hidden"> {card.code}</span>
                </Button>
              ))}
            </div>
          )}
        </footer>
      )}
    </article>
  );
});
