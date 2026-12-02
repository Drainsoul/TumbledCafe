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
   - Pusher and R2 keys can stay empty for now. Live updates and image uploads switch on once they're set.
3. Create the tables and the demo accounts:
   ```
   npm run db:migrate
   npm run db:seed
   ```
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
| `npm run db:seed` | Create the demo accounts |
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
