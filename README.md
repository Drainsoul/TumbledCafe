# Tumbled Cafe

A personal demo of a cafe ordering platform. Customers order online (delivery or scheduled pickup) or in the store (table service or counter pickup via a table QR code). Staff run a POS, a kitchen queue and rider deliveries. Managers and the owner manage products, stock, staff and settings.

**Nothing here is real.** Every customer account gets ₱10,000 of test credit, and no real payments or deliveries happen.

## Stack
- Next.js 16 (App Router, TypeScript, Cache Components), deployed on Vercel
- Neon Postgres with Drizzle ORM (PGlite for local development and tests)
- Auth.js v5 (email + password)
- Pusher Channels for live updates
- Cloudflare R2 for product images
- Tailwind CSS v4 + shadcn/ui (Base UI), lucide icons

## Getting started
Requires Node.js 22 or newer. The commands are the same on Windows and Linux.

1. Install dependencies:
   ```
   npm install
   ```
2. Copy `.env.example` to `.env.local` and fill it in:
   - `DATABASE_URL`: your Neon connection string. To try the app without Neon, use `pglite:./.pglite`, which keeps a local database in the `.pglite` folder.
   - `AUTH_SECRET`: any random string of 32+ characters (`npx auth secret` generates one).
   - `SEED_DEMO_PASSWORD`: the password for the demo accounts.
   - Pusher and R2 keys can stay empty for now. Without Pusher, live updates are off. Without R2, product photos uploaded in development are saved in the local `.uploads/` folder.
3. Create the tables and the demo accounts:
   ```
   npm run db:migrate
   npm run db:seed
   ```
   The seed also adds a sample menu (4 categories, 11 products, no photos) when the store has no categories yet.
4. Start the dev server, then open http://localhost:3000. Pages reload automatically when you save a file.
   ```
   npm run dev
   ```

### Demo accounts
`npm run db:seed` creates one account per role, all using `SEED_DEMO_PASSWORD`:

| Role | Email |
|---|---|
| Owner (admin) | owner@tumbled.test |
| Manager | manager@tumbled.test |
| Cashier | cashier@tumbled.test |
| Barista | barista@tumbled.test |
| Rider | rider@tumbled.test |
| Customer | customer@tumbled.test |

### Product photos (Cloudflare R2)
Managers upload photos from **Admin → Products**. The browser sends each file straight to R2 using a short-lived signed URL. Only JPG, PNG, WebP and AVIF are accepted, up to 5 MB.

1. Create an R2 bucket. Turn on its public access (an `r2.dev` URL or a custom domain) and copy that URL into `NEXT_PUBLIC_R2_PUBLIC_URL`.
2. Create an R2 API token with read and write access to the bucket. Copy its keys into `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY`, your account ID into `R2_ACCOUNT_ID`, and the bucket name into `R2_BUCKET`.
3. Add a CORS rule to the bucket so browsers can upload:
   ```json
   [
     {
       "AllowedOrigins": ["http://localhost:3000", "https://your-app.vercel.app"],
       "AllowedMethods": ["PUT"],
       "AllowedHeaders": ["content-type"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

### Inventory
Managers keep a storeroom in **Admin → Inventory**.

- Quantities are whole numbers of grams (g), millilitres (ml) or pieces (pcs). An item's unit can't change after it's created.
- Each product can have a recipe: how much of each item one unit uses. Edit it in the product form.
- A product shows **Sold out** when it's switched off, or when any recipe ingredient can't cover one unit. A product with no recipe is never sold out for stock.
- Restock, count and waste are recorded with who did it and why. Items at or below their low-stock level show in Admin.
- `npm run db:seed` also adds a sample storeroom and recipes for the sample menu.

### Ordering
The bag drawer's **Checkout** button opens `/checkout`. Prices and totals always come from the server.

| Who | How | Pays with |
|---|---|---|
| Signed-in | Delivery (address and phone, ₱49 fee), as soon as possible while the store is open | Wallet |
| Signed-in | Pickup at a time slot, today or tomorrow | Wallet |
| Signed-in or guest | In-store, after scanning a table's QR code: brought to the table or picked up at the counter | Wallet (accounts) or cash at the counter (guests) |

- Store settings live in the `store_settings` table. Defaults: open 7:00 AM to 9:00 PM daily (Asia/Manila), 15-minute pickup slots starting 30 minutes from now, at most 10 orders per slot, ₱49 delivery fee. Editing them in Admin arrives in M7.
- `npm run db:seed` creates tables 1 to 8 and prints each table's link (`/t/<token>`). Open one to order as that table. A table session lasts 3 hours on that device.
- Guests get a private tracking link (`/track/<token>`). Signed-in people see their orders under **Orders**. A table can have at most 3 unpaid guest orders waiting.
- Placing an order re-prices every line, checks the slot and the stock, charges the wallet and deducts stock in one database transaction. A double-clicked or retried submit returns the same order instead of charging twice.

### Operations
Staff open their screens from **Staff**, or the Kitchen, POS and Deliveries shortcuts in the header.

| Screen | Who | What it does |
|---|---|---|
| `/staff/kitchen` | Barista, cashier, manager, owner | Lanes for Later (pickups not due yet), New, Preparing and Ready. One tap moves an order one step on. Cashiers also hand orders over, and collect cash first when a guest hasn't paid. |
| `/staff/pos` | Cashier, manager, owner | Ring up counter or table sales. Take cash, or charge a customer's wallet with the 6-digit pay code from their **Wallet** page (valid 5 minutes, works once). |
| `/staff/rider` | Rider, manager, owner | **My deliveries** and **Ready to claim**. Claim a ready delivery, release it before pick up, mark it picked up, then delivered. Managers also see other riders' deliveries and can release them, mark them delivered or cancel them. |

- **Status:** orders move forward only (placed → preparing → ready → picked up / served). Deliveries go ready → on the way → delivered, moved by the rider who claimed them. A claimed order is still "ready" until the rider picks it up.
- **Deliveries:** simulated, with no map or ETA. Unclaimed cards show only the customer's first name and the first line of the address. The full address and phone appear once you claim it. Customers see the rider's first name and the times it left and arrived.
- **Cancel and refund:**
  - Customers and guests can cancel while an order is still placed.
  - Staff can cancel any unfinished order, with a reason the customer sees. Once a delivery is on the way, only a manager or the owner can cancel it.
  - Wallet payments are refunded in full, automatically. Paid cash is handed back by a cashier.
  - Stock is restored only when the kitchen hadn't started.
- **Pay codes:** 5 wrong codes in 10 minutes lock that cashier out of wallet charges for a while.
- **Notifications:** signed-in customers get a toast and a bell count when their order moves, and a list at `/notifications`. Browser alerts are opt-in from that page. Guests see their tracking page update.
- **Live updates:** with the Pusher keys set (`PUSHER_APP_ID`, `PUSHER_SECRET`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER`), screens refresh the moment something changes. Without them (local development), the kitchen and rider screens refresh every 5 seconds and customer pages every 10 seconds, plus whenever the tab regains focus.

**Try a delivery locally:**
1. Log in as the demo customer, add something to the bag and check out with **Delivery**.
2. As the barista, open `/staff/kitchen` and tap Start, then Ready.
3. As the rider, open `/staff/rider`, then tap Claim, Picked up and Delivered. Watch the customer's order page and bell.

### Admin
Managers and the owner open **Admin** from the header.

| Screen | Who | What it does |
|---|---|---|
| `/admin/settings` | Manager, owner | Opening hours per weekday, pickup slot length, prep time, days ahead, orders per slot, delivery fee, and a "Taking orders" switch. The switch pauses online and table orders; counter sales at the POS still work. |
| `/admin/tables` | Manager, owner | Add, deactivate or reactivate tables. **Rotate QR** gives a table a new code, and the old printed one stops working. **Print** shows the QR cards ready to print. |
| `/admin/staff` | Manager, owner | Create staff accounts, change a name or role, set a new password, deactivate or reactivate. Managers manage cashiers, baristas and riders; the owner also manages managers. Nobody changes their own account here. |
| `/admin/wallets` | Owner | Find any account and add test credit with a note. The account holder gets a notification. |
| `/admin/shifts` | Manager, owner | A week of shifts (Monday to Sunday, store time). Add a shift, remove one that hasn't started. Shifts are a schedule only: they don't change what anyone can do. Staff see their next shifts on **Staff**. |
| `/admin/reports` | Manager, owner | Sales by day (with a chart), top products and stock usage for today, the last 7 or 30 days, or custom dates (up to 92 days). A sale is an order that's paid and not cancelled, counted on the store-time day it was placed. |

- Accounts and tables are deactivated, never deleted, so order history stays.
- Deactivating someone, or moving them to a lower role, takes effect on their next request. A promotion shows up after they log in again. A new password doesn't sign out devices already in use; deactivate the account to cut access at once.
- A rider can't be deactivated or moved to another role while a delivery is on the way. Deliveries they've claimed but not picked up go back to **Ready to claim**.
- Staff accounts start with a ₱0 wallet. Top-ups are ₱1–₱50,000 each, and a double-submitted top-up is credited once.

## Scripts
| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server with auto-reload |
| `npm run build` / `npm start` | Production build and server |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types and run TypeScript |
| `npm test` | Unit and database tests (Vitest + in-memory PGlite, no accounts needed) |
| `npm run db:generate` | Create a migration after changing `lib/db/schema.ts` |
| `npm run db:migrate` | Apply migrations to `DATABASE_URL` |
| `npm run db:seed` | Create the demo accounts, sample menu, storeroom, recipes, store settings and tables (prints the table QR links) |
| `npm run db:studio` | Browse the database with Drizzle Studio |

## Roles
1. Guest
2. Customer
3. Cashier (staff)
4. Barista / Kitchen (staff)
5. Rider (staff)
6. Manager
7. Owner (admin)

## Contributing
- PR titles: `PR#<n>: <summary>`
- Issue titles: `ISS#<n>: <summary>`
