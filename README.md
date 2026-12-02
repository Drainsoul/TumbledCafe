# Tumbled Cafe

A personal demo of a cafe ordering platform. Customers order online (delivery or scheduled pickup) or in the store (table service or counter pickup via a table QR code). Staff run a POS, a kitchen queue and rider deliveries. Managers and the owner manage products, stock, staff and settings.

**Nothing here is real.** Every account gets ₱10,000 of test credit, and no real payments or deliveries happen.

## Stack
- Next.js (App Router, TypeScript), deployed on Vercel
- Neon Postgres with Drizzle ORM
- Auth.js v5
- Pusher Channels for live updates
- Cloudflare R2 for product images
- Tailwind CSS + shadcn/ui

## Getting started
_Setup steps are added as the app is scaffolded._

1. Copy `.env.example` to `.env.local` and fill in the values.
2. `npm install`
3. `npm run dev`, then open http://localhost:3000. The page reloads automatically when you save a file.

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
