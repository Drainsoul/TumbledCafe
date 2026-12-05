# Contributing to Tumbled Cafe

Thanks for your interest in contributing to Tumbled Cafe!

## 1. Before You Start

- Check existing [Issues](https://github.com/Drainsoul/TumbledCafe/issues) and [Pull Requests](https://github.com/Drainsoul/TumbledCafe/pulls) to avoid duplicate work.
- For bugs or feature ideas, use the provided issue templates (`ISS#<n>: <summary>`).
- Set up your local environment using [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## 2. Development Standards

- **Cross-platform:** All scripts and code must work on both **Windows and Linux** (use npm scripts / Node TypeScript scripts, avoid bash-only or PowerShell-only scripts, keep `LF` line endings).
- **Money & Stock Integrity:** Store currency as integer centavos and wrap all balance/inventory mutations in a single database transaction with appropriate row locks.
- **Server-Side Authorization:** Enforce role checks (`requireRole` / `requireRolePage`) in server actions and route handlers — never rely solely on UI visibility.
- **Tests:** Add or update Vitest unit/service tests for business logic changes, and Playwright E2E tests for major UI flows.

## 3. Submitting a Pull Request

1. Fork the repository and create a feature branch off `main`.
2. Run all checks before opening a PR:
   ```bash
   npm run typecheck
   npm run lint
   npm run test
   ```
   If you changed UI flows, also run `npm run test:e2e` against a running dev server.
3. Open a Pull Request using the PR template (`PR#<n>: <summary>`) with a clear description of what changed and how to test it.
