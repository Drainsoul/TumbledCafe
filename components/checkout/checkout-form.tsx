"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { CircleAlert, LogIn, ShoppingBag, Wallet } from "lucide-react";
import { placeOrderAction, quoteCheckoutAction } from "@/app/(site)/checkout/actions";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { useBag } from "@/lib/bag/store";
import { useCheckoutPrefs } from "@/lib/checkout/store";
import { formatPeso } from "@/lib/money";
import type { CheckoutProblem, Quote } from "@/lib/services/checkout";
import type { OrderMode } from "@/lib/store";
import { cn } from "@/lib/utils";
import { FulfillmentChoice, type ModeOption } from "./fulfillment-choice";
import { OrderSummary } from "./order-summary";
import { SlotPicker } from "./slot-picker";

export type CheckoutSlot = { at: string; label: string; dayLabel: "Today" | "Tomorrow"; remaining: number };

type Props = {
  account: { name: string; walletBalanceCents: number } | null;
  openNow: boolean;
  acceptingOrders: boolean;
  slots: CheckoutSlot[];
};

const noSubscribe = () => () => {};

/** Next delivers redirect() from a server action as a thrown error with a NEXT_REDIRECT digest. */
function isRedirectSignal(error: unknown): boolean {
  const digest = (error as { digest?: unknown } | null)?.digest;
  return typeof digest === "string" && digest.startsWith("NEXT_REDIRECT");
}
const QUOTE_DELAY_MS = 300;

export function CheckoutForm({ account, openNow, acceptingOrders, slots }: Props) {
  const bag = useBag();
  const prefs = useCheckoutPrefs();
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const requestId = useRef<string | null>(null);
  useFormA11y(formRef);

  const [inStoreTarget, setInStoreTarget] = useState<"table" | "counter">("table");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [guestName, setGuestName] = useState("");
  const [notes, setNotes] = useState("");
  const [slotAt, setSlotAt] = useState<string | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [problems, setProblems] = useState<CheckoutProblem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [placing, startPlacing] = useTransition();

  // Which ways of ordering are open to this visitor right now.
  const table = prefs.table;
  const options: ModeOption[] = [
    {
      mode: "delivery",
      label: "Delivery",
      detail: "To your door, as soon as it's ready.",
      disabledReason: !account ? "Log in to order delivery." : !openNow ? "We're closed right now." : undefined,
    },
    {
      mode: "pickup",
      label: "Pickup",
      detail: "Choose a time today or tomorrow.",
      disabledReason: !account ? "Log in to book a pickup." : !acceptingOrders || slots.length === 0 ? "No pickup times are open." : undefined,
    },
    {
      mode: "in-store",
      label: "In-store",
      detail: table ? `Table ${table.tableNumber}, or pick up at the counter.` : "Order from your table.",
      disabledReason: !table ? "Scan the QR code on your table to order in-store." : !openNow ? "We're closed right now." : undefined,
    },
  ];
  const enabled = options.filter((o) => !o.disabledReason);
  const mode: OrderMode = enabled.some((o) => o.mode === prefs.mode) ? prefs.mode : (enabled[0]?.mode ?? prefs.mode);
  const canOrderAtAll = enabled.length > 0;
  const fulfillment = mode === "delivery" ? "delivery" : mode === "pickup" ? "scheduled_pickup" : inStoreTarget;

  // Server prices for whatever is in the bag, refreshed shortly after the bag or the choice changes.
  const linesKey = JSON.stringify(bag.lines.map((l) => [l.productId, l.optionIds, l.quantity]));
  useEffect(() => {
    if (!hydrated || bag.lines.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const next = await quoteCheckoutAction({
          lines: bag.lines.map((l) => ({ productId: l.productId, optionIds: l.optionIds, quantity: l.quantity })),
          fulfillment,
        });
        if (!cancelled) setQuote(next);
      } catch {
        if (!cancelled) setQuote(null);
        if (!cancelled) setProblems([{ message: "We couldn't check prices just now. Check your connection, then change the bag or reload to try again." }]);
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, QUOTE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // linesKey stands in for bag.lines, which is a new array on every bag change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hydrated, linesKey, fulfillment]);

  useEffect(() => {
    if (attempt > 0 && problems.length) summaryRef.current?.focus();
  }, [attempt, problems]);

  const lineProblems = new Map((quote?.problems ?? []).filter((p) => p.lineKey).map((p) => [p.lineKey!, p]));
  const fieldError = (field: CheckoutProblem["field"]) => problems.find((p) => p.field === field)?.message;
  const total = quote?.totalCents ?? 0;
  const short = account != null && quote != null && total > account.walletBalanceCents;
  const ready =
    hydrated && canOrderAtAll && bag.lines.length > 0 && quote != null && !quoting && quote.problems.length === 0 && quote.lines.length > 0 && !short;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || placing || !quote) return;
    if (mode === "pickup" && !slotAt) {
      setProblems([{ field: "pickupSlotAt", message: "Choose a pickup time." }]);
      setAttempt((a) => a + 1);
      return;
    }
    // One id per attempt: a double click reuses it, so the server returns the same order instead of charging twice.
    requestId.current ??= crypto.randomUUID();
    const payload = {
      lines: bag.lines.map((l) => ({ productId: l.productId, optionIds: l.optionIds, quantity: l.quantity })),
      fulfillment,
      pickupSlotAt: mode === "pickup" ? (slotAt ?? undefined) : undefined,
      deliveryAddress: mode === "delivery" ? address : undefined,
      contactPhone: mode === "delivery" ? phone : undefined,
      notes,
      tableToken: mode === "in-store" ? table?.token : undefined,
      guestName: account ? undefined : guestName,
      expectedTotalCents: quote.totalCents,
      clientRequestId: requestId.current,
    };
    startPlacing(async () => {
      try {
        // On success the action redirects to the order page, which empties the bag.
        const result = await placeOrderAction(payload);
        requestId.current = null;
        setProblems(result.problems);
        if (result.quote) setQuote(result.quote);
      } catch (error) {
        // The redirect after a successful order is delivered as a thrown navigation signal.
        if (isRedirectSignal(error)) throw error;
        // Keep the request id: if the order did go through, trying again returns it instead of charging twice.
        setProblems([{ message: "Your order didn't go through because of a connection problem. Please try again." }]);
      }
      setAttempt((a) => a + 1);
    });
  }

  if (!hydrated) return <div className="h-96 animate-pulse rounded-lg bg-muted" aria-hidden="true" />;

  if (bag.lines.length === 0) {
    return (
      <section className="flex max-w-xl flex-col items-center gap-3 rounded-lg border border-border bg-card px-6 py-12 text-center shadow-card">
        <span className="flex size-14 items-center justify-center rounded-full bg-secondary text-secondary-foreground">
          <ShoppingBag className="size-6" aria-hidden="true" />
        </span>
        <p className="text-lg font-bold">Your bag is empty</p>
        <p className="text-sm text-muted-foreground">Add something from the menu, then come back to check out.</p>
        <Link href="/" className={cn(buttonVariants(), "mt-2 no-underline")}>
          Browse the menu
        </Link>
      </section>
    );
  }

  return (
    <form
      ref={formRef}
      onSubmit={submit}
      aria-labelledby={`${uid}-title`}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(320px,400px)]"
    >
      <h2 id={`${uid}-title`} className="visually-hidden">
        Place your order
      </h2>

      <div className="flex min-w-0 flex-col gap-6">
        {problems.length > 0 && (
          <div
            ref={summaryRef}
            tabIndex={-1}
            role="alert"
            aria-labelledby={`${uid}-problems`}
            className="flex flex-col gap-2 rounded-lg border-2 border-destructive bg-destructive-soft p-4 text-destructive outline-none focus-visible:ring-2 focus-visible:ring-destructive"
          >
            <h3 id={`${uid}-problems`} className="flex items-center gap-2 font-extrabold">
              <CircleAlert className="size-5" aria-hidden="true" />
              Your order wasn&apos;t placed
            </h3>
            <ul className="list-disc pl-6 text-sm font-semibold">
              {problems.map((p, i) => (
                <li key={i}>{p.message}</li>
              ))}
            </ul>
          </div>
        )}

        {!account && !table && (
          <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
            <p className="font-bold">Log in to order for delivery or pickup, or scan the QR code on your table.</p>
            <Link href="/login?callbackUrl=%2Fcheckout" className={cn(buttonVariants(), "self-start no-underline")}>
              <LogIn aria-hidden="true" />
              Log in
            </Link>
          </section>
        )}

        <section className="rounded-lg border border-border bg-card p-5 shadow-card">
          <FulfillmentChoice
            options={options}
            value={mode}
            onChange={prefs.setMode}
            errorId={fieldError("fulfillment") ? `${uid}-fulfillment-error` : undefined}
          />
          {fieldError("fulfillment") && (
            <p id={`${uid}-fulfillment-error`} className="mt-3 flex items-start gap-1.5 text-sm font-semibold text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
              {fieldError("fulfillment")}
            </p>
          )}
        </section>

        {canOrderAtAll && (
          <section className="flex flex-col gap-5 rounded-lg border border-border bg-card p-5 shadow-card">
            <h3 className="font-heading text-2xl">{mode === "delivery" ? "Delivery details" : mode === "pickup" ? "Pickup" : "In-store"}</h3>

            {mode === "delivery" && (
              <>
                <div className="field flex flex-col gap-1.5">
                  <Label htmlFor={`${uid}-address`} className="text-sm font-bold">
                    Delivery address
                  </Label>
                  <p id={`${uid}-address-hint`} className="text-sm text-muted-foreground">
                    Street, building, unit and city. Add landmarks if it helps the rider.
                  </p>
                  <textarea
                    id={`${uid}-address`}
                    name="deliveryAddress"
                    autoComplete="street-address"
                    required
                    minLength={10}
                    maxLength={200}
                    rows={3}
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    aria-describedby={[`${uid}-address-hint`, fieldError("deliveryAddress") && `${uid}-address-server`].filter(Boolean).join(" ")}
                    aria-invalid={fieldError("deliveryAddress") ? true : undefined}
                    data-error={`${uid}-address-error`}
                    className="rounded-lg border border-input bg-card px-4 py-3 text-base"
                  />
                  <p id={`${uid}-address-error`} className="field-error items-start gap-1.5 text-sm font-semibold text-destructive">
                    <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
                    <span>Enter the full address: street, building and city.</span>
                  </p>
                  {fieldError("deliveryAddress") && (
                    <p id={`${uid}-address-server`} className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Error" />
                      {fieldError("deliveryAddress")}
                    </p>
                  )}
                </div>
                <TextField
                  id="checkout-phone"
                  name="contactPhone"
                  label="Phone number"
                  type="tel"
                  autoComplete="tel"
                  inputMode="tel"
                  required
                  minLength={7}
                  maxLength={20}
                  pattern="[0-9+\- ]+"
                  hint="The rider calls this number if they can't find you."
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  errorText="Enter a phone number like 0917 123 4567."
                  serverError={fieldError("contactPhone")}
                  className="max-w-72"
                />
              </>
            )}

            {mode === "pickup" && (
              <SlotPicker
                slots={slots}
                value={slotAt}
                onChange={(at) => {
                  setSlotAt(at);
                  setProblems((ps) => ps.filter((p) => p.field !== "pickupSlotAt"));
                }}
                error={fieldError("pickupSlotAt")}
                errorId={`${uid}-slot-error`}
              />
            )}

            {mode === "in-store" && table && (
              <fieldset className="flex flex-col gap-2">
                <legend className="mb-1 font-bold">Where should we bring it?</legend>
                {(
                  [
                    ["table", `Bring it to Table ${table.tableNumber}`],
                    ["counter", "I'll pick it up at the counter"],
                  ] as const
                ).map(([value, label]) => (
                  <label key={value} className="flex min-h-11 cursor-pointer items-center gap-3 font-semibold">
                    <input
                      type="radio"
                      name="inStoreTarget"
                      value={value}
                      checked={inStoreTarget === value}
                      onChange={() => setInStoreTarget(value)}
                      className="size-5 accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            )}

            {!account && mode === "in-store" && (
              <TextField
                id="checkout-guest-name"
                name="guestName"
                label="Your name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={40}
                hint="We'll call this name when your order is ready."
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                errorText="Use 2 to 40 characters for your name."
                serverError={fieldError("guestName")}
                className="max-w-80"
              />
            )}

            <div className="field flex flex-col gap-1.5">
              <Label htmlFor={`${uid}-notes`} className="text-sm font-bold">
                Notes for the kitchen <span className="font-semibold text-muted-foreground">(optional)</span>
              </Label>
              <textarea
                id={`${uid}-notes`}
                name="notes"
                rows={2}
                maxLength={200}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="rounded-lg border border-input bg-card px-4 py-3 text-base"
              />
            </div>
          </section>
        )}
      </div>

      <div className="flex flex-col gap-4 lg:sticky lg:top-24">
        <OrderSummary
          lines={bag.lines}
          quote={quote}
          loading={quoting}
          lineProblems={lineProblems}
          onQty={bag.setQty}
          onRemove={bag.remove}
        />
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5 shadow-card">
          {account ? (
            <p className="flex items-center gap-2 text-sm">
              <Wallet className="size-5 text-primary" aria-hidden="true" />
              <span>
                Paid from your wallet · Balance <strong>{formatPeso(account.walletBalanceCents)}</strong>
              </span>
            </p>
          ) : (
            <p className="text-sm font-semibold">Pay {quote ? formatPeso(total) : "the total"} in cash at the counter.</p>
          )}
          {short && (
            <p role="status" className="flex items-start gap-1.5 text-sm font-semibold text-destructive">
              <CircleAlert className="mt-0.5 size-4 shrink-0" role="img" aria-label="Problem" />
              Not enough in your wallet for this order.
            </p>
          )}
          <Button type="submit" size="lg" className="min-h-12" disabled={!ready || placing} aria-describedby={`${uid}-place-note`}>
            {placing ? "Placing order…" : quote ? `Place order · ${formatPeso(total)}` : "Place order"}
          </Button>
          <p id={`${uid}-place-note`} className="text-xs text-muted-foreground">
            {quoting ? "Updating prices…" : "Prices are checked again when you place the order."}
          </p>
        </section>
      </div>
    </form>
  );
}
