"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, QrCode, RefreshCw } from "lucide-react";
import { createPayCodeAction } from "@/app/(site)/wallet/actions";
import { Button } from "@/components/ui/button";
import { channels, events } from "@/lib/realtime/channels";
import { useLiveRefresh } from "@/lib/realtime/use-live-refresh";
import { formatCountdown, reconcilePayCode, type LivePayCode as LiveCode } from "@/lib/wallet/countdown";
const LIVE_EVENTS = [events.notification] as const;

/**
 * "Pay in store": a 6-digit code the customer reads out at the counter, valid for 5 minutes.
 * While a code is showing, the page refreshes (live or every 10 s) so the card clears once the
 * cashier has used it: each refresh hands the server's view back in through `initial`.
 */
export function PayCodeCard({ userId, initial, renderedAt }: { userId: string; initial: LiveCode | null; renderedAt: string }) {
  const router = useRouter();
  const [live, setLive] = useState<LiveCode | null>(initial);
  // Each server render (a refresh) carries a new renderedAt: adopt the server's view then, even when it's
  // "no code" twice in a row (adjusting state during render, not in an effect).
  const [seenRender, setSeenRender] = useState(renderedAt);
  if (renderedAt !== seenRender) {
    setSeenRender(renderedAt);
    setLive((current) => reconcilePayCode(current, initial));
  }
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [, startRefresh] = useTransition();

  const msLeft = live ? Date.parse(live.expiresAt) - now : 0;
  const showing = live !== null && msLeft > 0;

  useEffect(() => {
    if (!live) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [live]);

  useLiveRefresh({
    channel: channels.user(userId),
    events: LIVE_EVENTS,
    refetch: async () => startRefresh(() => router.refresh()),
    pollMs: 10_000,
    paused: !showing,
  });

  function makeCode() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await createPayCodeAction();
        if (result.ok) {
          setLive({ code: result.code, expiresAt: result.expiresAt });
          setNow(Date.now());
        } else {
          setError(result.message);
        }
      } catch {
        setError("Couldn't make a code just now. Check your connection and try again.");
      }
    });
  }

  const seconds = Math.ceil(msLeft / 1000);
  const announcement = !live ? "" : !showing ? "Your pay code has expired." : seconds <= 60 ? "One minute left on your pay code." : "";

  return (
    <section aria-labelledby="pay-in-store" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
      <h2 id="pay-in-store" className="flex items-center gap-2 font-heading text-2xl">
        <QrCode className="size-5 text-primary" aria-hidden="true" />
        Pay in store
      </h2>
      <p className="text-sm text-muted-foreground">Show the cashier a code to pay from your wallet. Each code works once, for 5 minutes.</p>

      {showing ? (
        <div className="flex flex-col items-start gap-2">
          <p className="font-mono text-5xl font-bold tracking-[0.15em] tabular-nums" aria-label={`Pay code ${live.code.split("").join(" ")}`}>
            {live.code.slice(0, 3)}
            <span className="ml-3">{live.code.slice(3)}</span>
          </p>
          <p className="text-sm font-semibold">
            Expires in{" "}
            <span role="timer" aria-live="off" className="tabular-nums">
              {formatCountdown(msLeft)}
            </span>
          </p>
          <Button variant="outline" size="sm" onClick={makeCode} disabled={pending}>
            {pending ? <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : <RefreshCw aria-hidden="true" />}
            New code
          </Button>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-2">
          {live && <p className="text-sm font-semibold text-muted-foreground">That code has expired.</p>}
          <Button onClick={makeCode} disabled={pending} aria-busy={pending}>
            {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            {live ? "Make a new code" : "Show pay code"}
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm font-bold text-destructive">
          {error}
        </p>
      )}
      <p className="visually-hidden" aria-live="polite">
        {announcement}
      </p>
    </section>
  );
}
