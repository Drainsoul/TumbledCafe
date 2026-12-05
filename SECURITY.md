# Security Policy

## Supported Versions

Only the latest deployment on the `main` branch is actively maintained.

| Branch / Version | Supported |
|---|---|
| `main` (live demo) | Yes |
| Older commits | No |

## Demo Environment Notice

Tumbled Cafe is a **non-commercial demo application**:
- No real money, payment processors, or personal deliveries are handled.
- Visitor-created data is automatically wiped every day at 4:00 AM (Asia/Manila).
- Do not submit real passwords reused on other sites, real home addresses, or sensitive personal data.

## Security Architecture

- **Server-side authorization:** Every protected page, server action, and API route re-verifies the user's session and role against the database.
- **Transactional integrity:** Wallet charges, refunds, top-ups, and stock deductions execute inside single Postgres transactions with row locks and idempotency keys.
- **Protected endpoints:** The daily reset cron endpoint (`GET /api/cron/reset-demo`) requires a timing-safe `Authorization: Bearer <CRON_SECRET>` header; Pusher private channels are authorized per user/role at `/api/pusher/auth`.
- **Upload controls:** Product image uploads validate MIME type (JPG/PNG/WebP/AVIF) and size (≤ 5 MB) before issuing short-lived presigned URLs.

## Reporting a Vulnerability

Please **do not** open a public GitHub issue for security vulnerabilities.

Instead, report vulnerabilities privately via **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability** on this repository). Please include:
- A clear description of the issue and affected route/file.
- Steps to reproduce or a proof of concept.
- Potential impact and any suggested remediation.

We aim to acknowledge reports within 72 hours and address confirmed vulnerabilities promptly.
