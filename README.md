# Tumbled Cafe

A full-stack demo cafe ordering and operations platform — live at **[tumbledcafe.vercel.app](https://tumbledcafe.vercel.app)**.

> **Demo notice:** Tumbled Cafe is a non-commercial demo. Every customer account receives ₱10,000 in test credit, no real payments or deliveries happen, and **all visitor changes are reset daily at 4:00 AM (Asia/Manila)** while the 6 built-in test accounts stay intact.

---

## What It Does

### Customer Ordering
- **Menu & Customization:** 32 items across Coffee, Tea, Pastries, and Meals with sizes, milk choices, sweetness, ice levels, and multi-select add-ons.
- **Three Order Modes:** Delivery, scheduled pickup (Today/Tomorrow time slots), and in-store table QR ordering (account wallet or guest cash with private tracking link).
- **Live Order Tracking & Wallet:** Real-time status updates, notifications, self-cancel with automatic refund while `placed`, and one-time 6-digit in-store wallet pay codes.

### Staff Operations
- **Role-Scoped Workspaces:** Staff accounts only see their own tools (no customer menu, wallet, or bag).
- **POS (`/staff/pos`):** Walk-in counter/table sales for cash or customer wallet pay codes.
- **Kitchen Queue (`/staff/kitchen`):** Live lanes (*Later*, *New*, *Preparing*, *Ready*) with one-tap status progression and handover.
- **Rider Deliveries (`/staff/rider`):** Claim ready deliveries, pick up, and mark delivered.

### Store Management (`/admin`)
- **Catalog & Inventory:** Manage categories, products, options, R2 image uploads, storeroom stock, recipes, and automatic sold-out availability.
- **Operations & Reports:** Store hours and slot settings, printable table QR codes, staff accounts, owner wallet top-ups, shift schedules, and Manila-day sales/stock reports.

---

## Try It Live (Test Accounts)

Visit **[tumbledcafe.vercel.app/login](https://tumbledcafe.vercel.app/login)** and use one-click login for any role:

| Role | Email | Default Workspace |
|---|---|---|
| Customer | `customer@tumbled.test` | `/` (Menu, Orders, Wallet) |
| Cashier | `cashier@tumbled.test` | `/staff/pos` |
| Barista | `barista@tumbled.test` | `/staff/kitchen` |
| Rider | `rider@tumbled.test` | `/staff/rider` |
| Manager | `manager@tumbled.test` | `/admin` |
| Owner | `owner@tumbled.test` | `/admin` |

---

## Tech Stack

- **Framework:** Next.js 16 (App Router, TypeScript, Cache Components) on Vercel
- **Database:** Neon Postgres + Drizzle ORM (embedded PGlite for local dev & unit tests)
- **Auth:** Auth.js v5 (Credentials, JWT) with server-side role guards
- **Realtime & Storage:** Pusher Channels (`ap1`, automatic polling fallback) + Cloudflare R2
- **UI & Testing:** Tailwind CSS v4, shadcn/ui (Base UI), Lucide icons, Vitest, Playwright

---

## Documentation

- **Forking & Self-Hosting:** [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md) — local setup, environment variables, Neon/Pusher/R2/Vercel deployment, and daily reset cron.
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security Policy:** [SECURITY.md](SECURITY.md)
- **Terms & Privacy:** Available in-app at [`/terms`](https://tumbledcafe.vercel.app/terms)
- **License:** [MIT License](LICENSE)
