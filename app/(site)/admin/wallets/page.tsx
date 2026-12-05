import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Search } from "lucide-react";
import { TopUpForm } from "@/components/admin/top-up-form";
import { CardSkeleton, PageShell } from "@/components/site/page-shell";
import { Button, buttonVariants } from "@/components/ui/button";
import { requireRolePage } from "@/lib/auth/guards";
import { ROLE_LABELS } from "@/lib/auth/roles";
import { getDb } from "@/lib/db";
import { formatPeso } from "@/lib/money";
import { searchAccounts } from "@/lib/services/topups";
import { listWalletTransactions } from "@/lib/services/users";
import { STORE } from "@/lib/store";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Wallet top-ups" };

const TX_LABELS = { signup_credit: "Welcome credit", topup: "Top-up", payment: "Payment", refund: "Refund" } as const;
const dateFormat = new Intl.DateTimeFormat("en-PH", { dateStyle: "medium", timeStyle: "short", timeZone: STORE.timeZone });

export default function WalletsPage({ searchParams }: PageProps<"/admin/wallets">) {
  return (
    <PageShell title="Wallet top-ups" description="Add test credit to anyone's wallet. It's not real money.">
      <Suspense fallback={<CardSkeleton height={480} />}>
        <Wallets searchParams={searchParams} />
      </Suspense>
    </PageShell>
  );
}

async function Wallets({ searchParams }: { searchParams: PageProps<"/admin/wallets">["searchParams"] }) {
  await requireRolePage(["owner"], "/admin/wallets");
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.slice(0, 80) : "";
  const accountId = typeof params.account === "string" ? params.account : null;
  const db = getDb();
  const results = await searchAccounts(db, q);
  const selected = accountId ? results.find((a) => a.id === accountId) ?? null : null;
  const history = selected ? await listWalletTransactions(db, selected.id, 10) : [];

  return (
    <div className="flex flex-col gap-6">
      <search className="max-w-2xl">
        <form method="GET" action="/admin/wallets" className="flex flex-col gap-1.5">
          <label htmlFor="wallet-q" className="text-sm font-bold">
            Find an account
          </label>
          <p id="wallet-q-hint" className="text-sm text-muted-foreground">
            Search by email or name (at least 2 characters).
          </p>
          <div className="flex gap-2">
            <input
              id="wallet-q"
              type="search"
              name="q"
              defaultValue={q}
              minLength={2}
              maxLength={80}
              autoComplete="off"
              aria-describedby="wallet-q-hint"
              className="h-11 min-w-0 flex-1 rounded-full border border-input bg-card px-4 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            />
            <Button type="submit" size="lg">
              <Search aria-hidden="true" />
              Search
            </Button>
          </div>
        </form>
      </search>

      {q.length >= 2 && (
        <section aria-labelledby="results-title" className="flex max-w-2xl flex-col gap-3">
          <h2 id="results-title" className="text-lg font-extrabold">
            {results.length === 0 ? "No accounts match." : `${results.length} ${results.length === 1 ? "account" : "accounts"}`}
          </h2>
          <ul className="flex flex-col gap-2">
            {results.map((a) => (
              <li
                key={a.id}
                className={cn("flex flex-wrap items-center gap-3 rounded-lg border bg-card p-4 shadow-card", a.id === accountId ? "border-primary" : "border-border")}
              >
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{a.fullName}</p>
                  <p className="text-sm break-all text-muted-foreground">
                    {a.email} · {ROLE_LABELS[a.role]}
                  </p>
                </div>
                <p className="font-bold tabular-nums">{formatPeso(a.walletBalanceCents)}</p>
                <Link
                  href={`/admin/wallets?q=${encodeURIComponent(q)}&account=${a.id}`}
                  aria-current={a.id === accountId ? "true" : undefined}
                  className={cn(buttonVariants({ variant: a.id === accountId ? "default" : "outline", size: "sm" }), "no-underline")}
                >
                  Top up<span className="visually-hidden"> {a.fullName}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {selected && (
        <section aria-labelledby="selected-title" className="flex max-w-2xl flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="selected-title" className="font-heading text-2xl">
              {selected.fullName}
            </h2>
            <p className="text-muted-foreground">
              Balance <span className="font-bold text-foreground tabular-nums">{formatPeso(selected.walletBalanceCents)}</span>
            </p>
          </div>
          <TopUpForm key={selected.id} account={{ id: selected.id, fullName: selected.fullName }} />
          <div className="rounded-lg border border-border bg-card p-5 shadow-card">
            <h3 className="mb-3 font-bold">Recent activity</h3>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">No wallet activity yet.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {history.map((tx) => (
                  <li key={tx.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
                    <span>
                      <span className="font-bold">{TX_LABELS[tx.type]}</span>
                      <span className="text-muted-foreground"> · {dateFormat.format(tx.createdAt)}{tx.note ? ` · ${tx.note}` : ""}</span>
                    </span>
                    <span className={cn("font-bold tabular-nums", tx.amountCents > 0 && "text-success")}>
                      {tx.amountCents > 0 ? "+" : "−"}
                      {formatPeso(Math.abs(tx.amountCents))}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
