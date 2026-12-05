import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { requireUserPage } from "@/lib/auth/guards";
import { homeHrefForRole } from "@/lib/auth/nav";
import { isStaff } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { formatPeso } from "@/lib/money";
import { STORE } from "@/lib/store";
import { getLivePayCode } from "@/lib/services/pay-codes";
import { listWalletTransactions } from "@/lib/services/users";
import { PayCodeCard } from "@/components/wallet/pay-code-card";

export const metadata: Metadata = { title: "Wallet" };

const TX_LABELS = {
  signup_credit: "Welcome credit",
  topup: "Top-up",
  payment: "Payment",
  refund: "Refund",
} as const;

const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: STORE.timeZone });

export default function WalletPage() {
  return (
    <PageShell title="Wallet" description="Test credit for trying out the store. It isn't real money.">
      <Suspense fallback={<CardSkeleton height={320} />}>
        <WalletDetails />
      </Suspense>
    </PageShell>
  );
}

async function WalletDetails() {
  const user = await requireUserPage("/wallet");
  if (isStaff(user.role)) redirect(homeHrefForRole(user.role));
  const db = getDb();
  const [transactions, payCode] = await Promise.all([listWalletTransactions(db, user.id), getLivePayCode(db, user.id, new Date())]);
  const initialCode = payCode ? { code: payCode.code, expiresAt: payCode.expiresAt.toISOString() } : null;

  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <section className="rounded-lg bg-hero p-6 text-hero-foreground">
        <p className="text-sm font-bold">Balance</p>
        <p className="font-heading text-5xl">{formatPeso(user.walletBalanceCents)}</p>
      </section>
      <PayCodeCard userId={user.id} initial={initialCode} renderedAt={new Date().toISOString()} />
      <section aria-labelledby="history-title" className="rounded-lg border border-border bg-card p-6 shadow-card">
        <h2 id="history-title" className="font-heading text-2xl">
          History
        </h2>
        {transactions.length === 0 ? (
          <p className="mt-3 text-muted-foreground">No wallet activity yet.</p>
        ) : (
          <ul className="mt-2 divide-y divide-border">
            {transactions.map((tx) => (
              <li key={tx.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-bold">{TX_LABELS[tx.type]}</p>
                  <p className="text-sm text-muted-foreground">
                    <time dateTime={tx.createdAt.toISOString()}>{dateFormat.format(tx.createdAt)}</time>
                    {tx.orderCode ? (
                      <>
                        {" · "}
                        <Link href={`/orders/${tx.orderCode}`}>Order {tx.orderCode}</Link>
                      </>
                    ) : tx.note ? (
                      ` · ${tx.note}`
                    ) : (
                      ""
                    )}
                  </p>
                </div>
                <div className="text-right">
                  <p className={tx.amountCents > 0 ? "font-extrabold text-success" : "font-extrabold"}>
                    {tx.amountCents > 0 ? "+" : "−"}
                    {formatPeso(Math.abs(tx.amountCents))}
                  </p>
                  <p className="text-sm text-muted-foreground">Balance {formatPeso(tx.balanceAfterCents)}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
