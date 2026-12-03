"use client";

import { useId, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { cancelGuestOrderAction, cancelMyOrderAction, type CancelActionResult } from "@/app/(site)/orders/actions";
import { Button } from "@/components/ui/button";
import { ModalDialog } from "@/components/ui/modal-dialog";
import { formatPeso } from "@/lib/money";

export type CancelTarget = { code: string } | { token: string };

/** "Cancel order" for the person who placed it, while the kitchen hasn't started. */
export function CancelOrderButton({
  target,
  totalCents,
  paidFromWallet,
  open,
  onOpenChange,
}: {
  target: CancelTarget;
  totalCents: number;
  paidFromWallet: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const uid = useId();
  const router = useRouter();
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function confirm(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    startTransition(async () => {
      let result: CancelActionResult;
      try {
        result = "code" in target ? await cancelMyOrderAction({ code: target.code, reason }) : await cancelGuestOrderAction({ token: target.token, reason });
      } catch {
        result = { ok: false, message: "Couldn't reach the store. Check your connection and try again." };
      }
      if (!result.ok) {
        setError(result.message);
        return;
      }
      onOpenChange(false);
      router.refresh();
      // After the dialog has closed: a toast shown while the page is inert would be missed.
      setTimeout(
        () => toast.success(result.ok && result.refundedCents && paidFromWallet ? `Order cancelled. ${formatPeso(result.refundedCents)} is back in your wallet.` : "Order cancelled."),
        50,
      );
    });
  }

  return (
    <>
      <Button variant="outline" onClick={() => onOpenChange(true)}>
        Cancel order
      </Button>
      <ModalDialog open={open} onClose={() => onOpenChange(false)} labelledBy={`${uid}-title`} describedBy={`${uid}-desc`}>
        <form onSubmit={confirm} className="flex flex-col gap-4 p-6">
          <h2 id={`${uid}-title`} className="font-heading text-3xl">
            Cancel this order?
          </h2>
          <p id={`${uid}-desc`} className="text-[15px]">
            {paidFromWallet ? `${formatPeso(totalCents)} goes straight back to your wallet.` : "You haven't paid anything, so there's nothing to refund."}
          </p>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={`${uid}-reason`} className="text-sm font-bold">
              Reason <span className="font-semibold text-muted-foreground">(optional)</span>
            </label>
            <textarea
              id={`${uid}-reason`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={200}
              rows={2}
              className="min-h-11 rounded-lg border border-input bg-card px-4 py-2.5 text-[15px] outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm font-bold text-destructive">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Keep order
            </Button>
            <Button type="submit" variant="destructive" disabled={pending} aria-busy={pending}>
              {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
              Cancel order
            </Button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}
