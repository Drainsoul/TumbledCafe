import type { Metadata } from "next";
import Link from "next/link";
import { PageShell } from "@/components/site/page-shell";

export const metadata: Metadata = {
  title: "Terms & Privacy",
  description: "Demo terms of use, daily data reset schedule, and privacy notice for Tumbled Cafe.",
};

const SECTIONS = [
  {
    id: "demo-only",
    title: "1. Non-commercial demo only",
    body: [
      "Tumbled Cafe is a personal, non-commercial portfolio and demonstration web application. No real cafe operates through this site, and no real food, drinks, deliveries, or commercial transactions are fulfilled.",
      "All wallet balances—including the ₱10,000 sign-up credit and any owner top-ups—are fictional test credits with zero monetary value. They cannot be redeemed, transferred, or refunded for real currency.",
    ],
  },
  {
    id: "daily-reset",
    title: "2. What happens to your data (daily reset)",
    body: [
      "To keep the demo clean for visitors, the live database is automatically reset every day at 4:00 AM (Asia/Manila). During this reset, all visitor-created accounts, orders, kitchen/delivery activity, notifications, shift schedules, and catalog, inventory, table, or settings edits are permanently deleted.",
      "Only the 6 built-in test accounts (Customer, Cashier, Barista, Rider, Manager, and Owner) and the default sample menu, inventory, tables, and store settings are preserved and restored.",
    ],
  },
  {
    id: "no-sensitive-data",
    title: "3. Do not submit sensitive personal information",
    body: [
      "Because this is a public demo environment with shared test accounts (including Admin and Staff test roles that can view orders and accounts), do not enter real passwords that you reuse on other services, real home addresses, real phone numbers, or any confidential or financial information.",
      "Use placeholder details when testing checkout, delivery, or sign-up flows.",
    ],
  },
  {
    id: "cookies-storage",
    title: "4. Cookies and local storage",
    body: [
      "This app uses essential HTTP-only session cookies (via Auth.js) solely to keep you signed in, and browser local storage to remember your shopping bag and selected order mode on your device.",
      "We do not run third-party advertising trackers or sell visitor data.",
    ],
  },
  {
    id: "liability",
    title: "5. No warranty & limitation of liability",
    body: [
      'This application is provided "as is" under the MIT License, without warranty of any kind, express or implied. By using this site, you agree that the project author and contributors are not liable for any loss of data, downtime, or damages arising from your use of this demo.',
    ],
  },
  {
    id: "credits",
    title: "6. Third-party assets",
    body: [
      "Stand-in menu photography is sourced via Unsplash under the Unsplash License. All source code is open source under the MIT License.",
    ],
  },
] as const;

export default function TermsPage() {
  return (
    <PageShell
      title="Terms & Privacy"
      description="How this demo works, what happens to test data, and legal terms of use."
    >
      <div className="flex max-w-2xl flex-col gap-6 rounded-lg border border-border bg-card p-6 shadow-card md:p-8">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
          Last updated: December 2026
        </p>

        {SECTIONS.map((section) => (
          <section key={section.id} aria-labelledby={section.id} className="flex flex-col gap-2">
            <h2 id={section.id} className="font-heading text-xl text-foreground">
              {section.title}
            </h2>
            {section.body.map((paragraph, index) => (
              <p key={index} className="text-sm leading-relaxed text-muted-foreground">
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        <div className="border-t border-border pt-4 text-sm text-muted-foreground">
          <Link href="/" className="font-semibold text-primary underline underline-offset-4 hover:no-underline">
            Back to Tumbled Cafe
          </Link>
        </div>
      </div>
    </PageShell>
  );
}
