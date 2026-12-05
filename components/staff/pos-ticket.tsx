"use client";

import { useEffect, useId, useRef, useState, useTransition, type Dispatch, type FormEvent } from "react";
import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";
import { placePosAction, quotePosAction, type PosActionResult } from "@/app/(site)/staff/pos/actions";
import { OrderSummary } from "@/components/checkout/order-summary";
import { Button } from "@/components/ui/button";
import type { BagAction } from "@/lib/bag/bag";
import { formatPeso } from "@/lib/money";
import type { TicketLine } from "@/lib/pos/ticket";
import type { CheckoutProblem, Quote } from "@/lib/services/checkout";
import { cn } from "@/lib/utils";

export type PosTable = { id: string; number: number };

const QUOTE_DELAY_MS = 300;
type Success = Extract<PosActionResult, { ok: true }>;

function Pills<T extends string>({ legend, name, value, options, onChange }: { legend: string; name: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-2 text-sm font-bold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => (
          <label
            key={o.value}
            className={cn(
              "flex min-h-11 cursor-pointer items-center rounded-md border px-4 text-sm font-bold transition-colors duration-200 has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
              value === o.value ? "border-primary bg-primary text-primary-foreground" : "border-input bg-card hover:bg-muted",
            )}
          >
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="visually-hidden" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The ticket: lines with server prices, where it goes, the call-out name, payment, and Charge. */
export function PosTicket({ ticket, dispatch, tables }: { ticket: TicketLine[]; dispatch: Dispatch<BagAction>; tables: PosTable[] }) {
  const uid = useId();
  const summaryRef = useRef<HTMLDivElement>(null);
  const successRef = useRef<HTMLHeadingElement>(null);
  const requestId = useRef<string | null>(null);

  const [fulfillment, setFulfillment] = useState<"counter" | "table">("counter");
  const [tableId, setTableId] = useState("");
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [payment, setPayment] = useState<"cash" | "wallet">("cash");
  const [payCode, setPayCode] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [problems, setProblems] = useState<CheckoutProblem[]>([]);
  const [attempt, setAttempt] = useState(0);
  const [success, setSuccess] = useState<Success | null>(null);
  const [charging, startCharging] = useTransition();

  const linesKey = JSON.stringify(ticket.map((l) => [l.productId, l.optionIds, l.quantity]));
  useEffect(() => {
    if (ticket.length === 0) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoting(true);
      try {
        const next = await quotePosAction({ lines: ticket.map((l) => ({ productId: l.productId, optionIds: l.optionIds, quantity: l.quantity })), fulfillment });
        if (!cancelled) setQuote(next);
      } catch {
        if (!cancelled) setQuote(null);
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }, QUOTE_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // linesKey stands in for the ticket, which is a new array on every change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linesKey, fulfillment]);

  useEffect(() => {
    if (attempt > 0 && problems.length) summaryRef.current?.focus();
  }, [attempt, problems]);
  useEffect(() => {
    if (success) successRef.current?.focus();
  }, [success]);

  const lineProblems = new Map((quote?.problems ?? []).filter((p) => p.lineKey).map((p) => [p.lineKey!, p]));
  const fieldError = (field: string) => problems.find((p) => (p.field as string | undefined) === field)?.message;
  const ready = ticket.length > 0 && quote !== null && !quoting && quote.problems.length === 0 && quote.lines.length > 0;
  const total = quote?.totalCents ?? 0;

  function charge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || charging || !quote) return;
    // One id per attempt: a double tap returns the same sale instead of charging twice.
    requestId.current ??= crypto.randomUUID();
    const payload = {
      lines: ticket.map((l) => ({ productId: l.productId, optionIds: l.optionIds, quantity: l.quantity })),
      fulfillment,
      tableId: fulfillment === "table" ? tableId || undefined : undefined,
      name,
      notes,
      payment,
      payCode: payment === "wallet" ? payCode : undefined,
      expectedTotalCents: quote.totalCents,
      clientRequestId: requestId.current,
    };
    startCharging(async () => {
      try {
        const result = await placePosAction(payload);
        requestId.current = null;
        if (result.ok) {
          setSuccess(result);
          setProblems([]);
          return;
        }
        setProblems(result.problems);
        if (result.quote) setQuote(result.quote);
      } catch {
        // Keep the request id: if the sale did go through, charging again returns it instead of a second sale.
        setProblems([{ message: "The sale didn't go through because of a connection problem. Try again." }]);
      }
      setAttempt((a) => a + 1);
    });
  }

  function newSale() {
    dispatch({ type: "clear" });
    setSuccess(null);
    setQuote(null);
    setProblems([]);
    setName("");
    setNotes("");
    setPayCode("");
    setPayment("cash");
    setFulfillment("counter");
    setTableId("");
    requestId.current = null;
  }

  if (success) {
    return (
      <section id="ticket" aria-labelledby={`${uid}-done`} className="flex scroll-mt-20 flex-col items-start gap-3 rounded-lg bg-hero p-6 text-hero-foreground lg:sticky lg:top-20">
        <CircleCheck className="size-8" aria-hidden="true" />
        <h2 id={`${uid}-done`} ref={successRef} tabIndex={-1} className="font-heading text-5xl tracking-wide outline-none">
          {success.order.code}
        </h2>
        <p className="font-bold">{success.paidBy ? `Paid from ${success.paidBy.firstName}'s wallet` : "Paid in cash"}</p>
        <p className="text-sm">The kitchen has it. Call it out by this code.</p>
        <Button size="lg" variant="secondary" className="mt-2 w-full" onClick={newSale}>
          New sale
        </Button>
      </section>
    );
  }

  return (
    <form id="ticket" onSubmit={charge} noValidate aria-labelledby={`${uid}-title`} className="flex scroll-mt-20 flex-col gap-4 lg:sticky lg:top-20">
      <h2 id={`${uid}-title`} className="visually-hidden">
        Ticket
      </h2>
      {problems.length > 0 && (
        <div
          ref={summaryRef}
          tabIndex={-1}
          role="alert"
          className="flex flex-col gap-2 rounded-lg border-2 border-destructive bg-destructive-soft p-4 text-destructive outline-none focus-visible:ring-2 focus-visible:ring-destructive"
        >
          <p className="flex items-center gap-2 font-extrabold">
            <CircleAlert className="size-5" aria-hidden="true" />
            Not charged
          </p>
          <ul className="list-disc pl-6 text-sm font-semibold">
            {problems.map((p, i) => (
              <li key={i}>{p.message}</li>
            ))}
          </ul>
        </div>
      )}

      {ticket.length === 0 ? (
        <p className="rounded-lg border border-dashed border-input bg-card px-5 py-10 text-center text-muted-foreground">Tap items on the menu to start a sale.</p>
      ) : (
        <OrderSummary
          title="Ticket"
          chooseAgain={false}
          lines={ticket}
          quote={quote}
          loading={quoting}
          lineProblems={lineProblems}
          onQty={(key, quantity) => dispatch({ type: "setQty", key, quantity })}
          onRemove={(key) => dispatch({ type: "remove", key })}
        />
      )}

      <div className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
        <Pills legend="Where" name="fulfillment" value={fulfillment} onChange={setFulfillment} options={[{ value: "counter", label: "Counter" }, { value: "table", label: "Table" }]} />
        {fulfillment === "table" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-table`} className="text-sm font-bold">
              Table
            </label>
            <select
              id={`${uid}-table`}
              value={tableId}
              onChange={(e) => setTableId(e.target.value)}
              aria-invalid={fieldError("tableId") ? true : undefined}
              aria-describedby={fieldError("tableId") ? `${uid}-table-error` : undefined}
              className="min-h-11 rounded-md border border-input bg-card px-4 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            >
              <option value="">Choose a table</option>
              {tables.map((t) => (
                <option key={t.id} value={t.id}>
                  Table {t.number}
                </option>
              ))}
            </select>
            {fieldError("tableId") && (
              <p id={`${uid}-table-error`} className="text-sm font-semibold text-destructive">
                {fieldError("tableId")}
              </p>
            )}
          </div>
        )}

        <Pills legend="Payment" name="payment" value={payment} onChange={setPayment} options={[{ value: "cash", label: "Cash" }, { value: "wallet", label: "Wallet" }]} />

        {payment === "wallet" && (
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-code`} className="text-sm font-bold">
              Pay code
            </label>
            <p id={`${uid}-code-hint`} className="text-sm text-muted-foreground">
              The customer opens Wallet and reads out the 6 digits.
            </p>
            <input
              id={`${uid}-code`}
              name="payCode"
              type="text"
              inputMode="numeric"
              pattern="\d{6}"
              maxLength={6}
              autoComplete="off"
              enterKeyHint="done"
              value={payCode}
              onChange={(e) => {
                setPayCode(e.target.value.replace(/\D/g, ""));
                setProblems((ps) => ps.filter((p) => (p.field as string | undefined) !== "payCode"));
              }}
              aria-invalid={fieldError("payCode") ? true : undefined}
              aria-describedby={[`${uid}-code-hint`, fieldError("payCode") ? `${uid}-code-error` : ""].filter(Boolean).join(" ")}
              className="min-h-12 w-44 rounded-md border border-input bg-card px-4 font-mono text-xl tracking-[0.4em] tabular-nums outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
            />
            {fieldError("payCode") && (
              <p id={`${uid}-code-error`} className="text-sm font-semibold text-destructive">
                {fieldError("payCode")}
              </p>
            )}
          </div>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-name`} className="text-sm font-bold">
            Name for the call-out{payment === "wallet" && <span className="font-semibold text-muted-foreground"> (optional)</span>}
          </label>
          <input
            id={`${uid}-name`}
            name="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={40}
            autoComplete="off"
            aria-invalid={fieldError("name") ? true : undefined}
            aria-describedby={fieldError("name") ? `${uid}-name-error` : undefined}
            className="min-h-11 rounded-md border border-input bg-card px-4 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive"
          />
          {fieldError("name") && (
            <p id={`${uid}-name-error`} className="text-sm font-semibold text-destructive">
              {fieldError("name")}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor={`${uid}-notes`} className="text-sm font-bold">
            Notes <span className="font-semibold text-muted-foreground">(optional)</span>
          </label>
          <textarea
            id={`${uid}-notes`}
            name="notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={200}
            rows={2}
            className="min-h-11 rounded-lg border border-input bg-card px-4 py-2.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
          />
        </div>

        <Button type="submit" size="lg" className="w-full" disabled={charging || ticket.length === 0} aria-busy={charging}>
          {charging && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          {charging ? "Charging…" : ready ? (payment === "cash" ? `Collect ${formatPeso(total)} cash` : `Charge ${formatPeso(total)}`) : "Charge"}
        </Button>
      </div>
    </form>
  );
}
