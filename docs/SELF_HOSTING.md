# Self-Hosting & Local Development Guide

This guide covers forking Tumbled Cafe, running it locally with zero cloud accounts, and deploying your own instance to Vercel + Neon + Pusher + Cloudflare R2.

---

## 1. Prerequisites

- **Node.js 22+** (works identically on Windows and Linux)
- **npm** (included with Node.js)

---

## 2. Quick Local Setup (No Cloud Accounts Required)

Tumbled Cafe supports embedded **PGlite**, local `.uploads/` storage, and polling fallback out of the box.

1. **Fork and clone** the repository, then install dependencies:
   ```bash
   npm install
   ```

2. **Create `.env.local`** from `.env.example`:
   ```bash
   cp .env.example .env.local
   ```
   Fill in the minimum local values:
   ```env
   DATABASE_URL=pglite:./.pglite
   AUTH_SECRET=<run: npx auth secret>
   AUTH_URL=http://localhost:3000
   SEED_DEMO_PASSWORD=change-me-local-pass
   ```
   *(Leave Pusher, R2, and `CRON_SECRET` empty for local dev.)*

3. **Migrate and seed the local database:**
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
   This creates the 6 role test accounts, 32 sample menu items with options/add-ons, 17 inventory items with recipes, 8 cafe tables (printing their `/t/<token>` QR links), and default store settings.

4. **Start the dev server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

> **Local PGlite note:** PGlite is single-connection. Stop `npm run dev` before running `npm run db:seed`, `npm run db:reset-demo`, or `npm run build` against `.pglite`.

---

## 3. Environment Variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | Yes | Neon pooled Postgres URL (or `pglite:./.pglite` locally) |
| `AUTH_SECRET` | Yes | Random 32+ character Auth.js signing secret (`npx auth secret`) |
| `AUTH_URL` | Yes | Public origin of your app (e.g. `https://your-app.vercel.app`) |
| `SEED_DEMO_PASSWORD` | Yes | Password for the 6 seeded test accounts (8+ chars) |
| `CRON_SECRET` | Production | Random 32+ char Bearer secret for `GET /api/cron/reset-demo` |
| `PUSHER_APP_ID`, `PUSHER_SECRET`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER` | Optional | Live realtime updates (recommended cluster: `ap1`); falls back to 5–10s polling when unset |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`, `NEXT_PUBLIC_R2_PUBLIC_URL` | Optional | Presigned direct browser uploads for Admin product photos (JPG/PNG/WebP/AVIF, max 5 MB) |

---

## 4. Deploying Your Own Instance

### A. Neon Postgres
1. Create a free Neon database (either on [neon.tech](https://neon.tech) or via **Vercel Dashboard → Storage → Neon**).
2. Add the pooled connection string as `DATABASE_URL` in Vercel.

### B. Pusher Channels (Optional)
1. Create a free Channels app (cluster `ap1` or nearest region).
2. Add `PUSHER_APP_ID`, `PUSHER_SECRET`, `NEXT_PUBLIC_PUSHER_KEY`, and `NEXT_PUBLIC_PUSHER_CLUSTER` to Vercel.

### C. Cloudflare R2 (Optional)
1. Create an R2 bucket with public access (`r2.dev` or custom domain) and an API token with Object Read & Write permissions.
2. Add a CORS policy to the bucket allowing browser uploads from your origin:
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

### D. Vercel & Daily Demo Reset
1. Import your forked repo into Vercel and add the environment variables above.
2. `vercel.json` automatically runs `npm run db:migrate && npm run db:seed && npm run build` on each deploy.
3. `vercel.json` also schedules `GET /api/cron/reset-demo` daily at `0 20 * * *` UTC (**4:00 AM Asia/Manila**). Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically.
   - To disable the daily reset on your fork, remove the `crons` block from `vercel.json`.
   - To trigger a reset manually locally: `npm run db:reset-demo`.

---

## 5. Useful Commands

| Command | Description |
|---|---|
| `npm run dev` | Start Next.js dev server with Fast Refresh |
| `npm run build` | Production Next.js build |
| `npm run typecheck` | Run `next typegen` + TypeScript type checking |
| `npm run lint` | Run ESLint |
| `npm run test` | Run Vitest unit & service tests (in-memory PGlite) |
| `npm run test:e2e` | Run Playwright E2E tests against `PLAYWRIGHT_BASE_URL` (default `http://localhost:3000`) |
| `npm run db:migrate` | Apply Drizzle SQL migrations |
| `npm run db:seed` | Idempotently seed demo accounts, menu, inventory, recipes & tables |
| `npm run db:reset-demo` | Wipe visitor data and restore canonical demo state (preserves test accounts) |
