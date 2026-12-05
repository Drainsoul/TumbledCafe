"use client";

import { useActionState, useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { topUpAction } from "@/app/(site)/admin/wallets/actions";
import { FormAlert } from "@/components/forms/form-alert";
import { TextField } from "@/components/forms/text-field";
import { useFormA11y } from "@/components/forms/use-form-a11y";
import { Button } from "@/components/ui/button";
import type { AdminFormState } from "@/lib/admin/form-state";
import { formatPeso, parsePesoToCents } from "@/lib/money";

const initialState: AdminFormState = { attempt: 0 };

/**
 * Top up one account. The request id is made once per form fill, so a double click or a retry
 * after a lost response credits once; a successful top-up starts a fresh id.
 */
export function TopUpForm({ account }: { account: { id: string; fullName: string } }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(topUpAction, initialState);
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  useFormA11y(formRef);
  const [requestId, setRequestId] = useState(() => crypto.randomUUID());
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [lastAmount, setLastAmount] = useState("");
  // After a success, clear the form and take a new request id (state adjusted during render).
  const [settledFor, setSettledFor] = useState(0);
  if (state.ok && state.attempt !== settledFor) {
    setSettledFor(state.attempt);
    setLastAmount(amount);
    setRequestId(crypto.randomUUID());
    setAmount("");
    setNote("");
  }

  useEffect(() => {
    if (!state.ok) return;
    const cents = parsePesoToCents(lastAmount);
    toast.success(cents ? `${formatPeso(cents)} added to ${account.fullName}'s wallet.` : `Added to ${account.fullName}'s wallet.`);
    router.refresh();
    // Only on a new result.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <form ref={formRef} action={action} aria-labelledby={`${uid}-title`} className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5 shadow-card">
      <h3 id={`${uid}-title`} className="font-bold">
        Add test credit
      </h3>
      <input type="hidden" name="userId" value={account.id} />
      <input type="hidden" name="clientRequestId" value={requestId} />
      <FormAlert message={state.ok ? undefined : state.message} version={state.attempt} />
      <TextField
        id="topup-amount"
        name="amount"
        label="Amount (₱)"
        hint="Between ₱1 and ₱50,000."
        inputMode="decimal"
        pattern="₱?\s*[0-9,]+(\.[0-9]{1,2})?"
        required
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        errorText="Enter an amount like 500 or 500.50."
        serverError={state.fieldErrors?.amount}
        className="max-w-48"
      />
      <TextField
        id="topup-note"
        name="note"
        label="Note"
        hint="They see this in their wallet and notification."
        required
        minLength={3}
        maxLength={200}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        errorText="Add a short note (3 to 200 characters)."
        serverError={state.fieldErrors?.note}
      />
      <div>
        <Button type="submit" size="lg" disabled={pending} aria-busy={pending}>
          {pending && <LoaderCircle className="animate-spin motion-reduce:animate-none" aria-hidden="true" />}
          Top up {account.fullName}
        </Button>
      </div>
    </form>
  );
}
