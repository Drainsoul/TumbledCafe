"use client";

import { useId, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import type { Order, OrderStatus } from "@/lib/db/schema";
import { formatPeso } from "@/lib/money";

/** What the dialog needs to know about an order. Kitchen cards and rider cards both fit. */
export type CancelSubject = {
  id: string;
  code: string;
  displayName: string;
  status: OrderStatus;
  paymentMethod: Order["paymentMethod"];
  paymentStatus: Order["paymentStatus"];
  totalCents: number;
};

const QUICK_REASONS = ["Out of an ingredient", "Customer asked", "Duplicate order"] as const;
const ON_THE_WAY_REASONS = ["Rider couldn't reach the customer", "Customer asked", "Order damaged"] as const;

function stockLine(status: OrderStatus): string | null {
  if (status === "placed") return null;
  if (status === "out_for_delivery") return "The food has left, so stock isn't put back.";
  return "Ingredients stay used: the kitchen already started it.";
}

function refundLine(order: CancelSubject): string {
  if (order.paymentStatus !== "paid") return "Nothing was paid, so there's nothing to refund.";
  if (order.paymentMethod === "wallet") return `${formatPeso(order.totalCents)} goes back to ${order.displayName}'s wallet.`;
  return `Hand back ${formatPeso(order.totalCents)} in cash.`;
}

/** Staff cancel: a required reason, what happens to the money, and whether the stock comes back. */
export function CancelOrderDialog<T extends CancelSubject>({
  order,
  canHandleCash,
  onClose,
  onConfirm,
}: {
  order: T | null;
  canHandleCash: boolean;
  onClose: () => void;
  onConfirm: (order: T, reason: string) => Promise<string | null>;
}) {
  const uid = useId();
  return (
    <ModalDialog open={order !== null} onClose={onClose} labelledBy={`${uid}-title`} describedBy={`${uid}-desc`}>
      {order && <Body key={order.id} order={order} uid={uid} canHandleCash={canHandleCash} onClose={onClose} onConfirm={onConfirm} />}
    </ModalDialog>
  );
}

function Body<T extends CancelSubject>({
  order,
  uid,
  canHandleCash,
  onClose,
  onConfirm,
}: {
  order: T;
  uid: string;
  canHandleCash: boolean;
  onClose: () => void;
  onConfirm: (order: T, reason: string) => Promise<string | null>;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const paidCash = order.paymentMethod === "cash" && order.paymentStatus === "paid";
  const blocked = paidCash && !canHandleCash;
  const stock = stockLine(order.status);
  const quickReasons = order.status === "out_for_delivery" ? ON_THE_WAY_REASONS : QUICK_REASONS;

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reason.trim().length < 3) {
      setError("Give a reason for cancelling.");
      return;
    }
    setSaving(true);
    const problem = await onConfirm(order, reason.trim());
    setSaving(false);
    if (problem) setError(problem);
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4 p-6">
      <h2 id={`${uid}-title`} className="font-heading text-3xl">
        Cancel {order.code}?
      </h2>
      <div id={`${uid}-desc`} className="flex flex-col gap-1 text-[15px]">
        {blocked ? (
          <p className="font-bold">Ask a cashier to cancel: the cash needs handing back.</p>
        ) : (
          <>
            <p className="font-bold">{refundLine(order)}</p>
            {stock && <p className="text-muted-foreground">{stock}</p>}
          </>
        )}
      </div>

      {!blocked && (
        <>
          <div className="flex flex-col gap-2">
            <label htmlFor={`${uid}-reason`} className="font-bold">
              Reason <span className="font-semibold text-muted-foreground">(the customer sees this)</span>
            </label>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Quick reasons">
              {quickReasons.map((r) => (
                <Button key={r} type="button" variant="secondary" size="sm" aria-pressed={reason === r} onClick={() => setReason(r)}>
                  {r}
                </Button>
              ))}
            </div>
            <textarea
              id={`${uid}-reason`}
              name="reason"
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setError(null);
              }}
              maxLength={200}
              rows={2}
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${uid}-error` : undefined}
              className="min-h-11 rounded-lg border border-input bg-card px-4 py-2.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            {error && (
              <p id={`${uid}-error`} className="text-sm font-bold text-destructive" role="alert">
                {error}
              </p>
            )}
          </div>
        </>
      )}

      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Keep order
        </Button>
        {!blocked && (
          <Button type="submit" variant="destructive" disabled={saving} aria-busy={saving}>
            {saving && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
            Cancel order
          </Button>
        )}
      </div>
    </form>
  );
}
