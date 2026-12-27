# Testing strategy (TDD)

Every new behavior or bug fix in EC Finance must follow **red → green → refactor**.

## Workflow

1. **Red:** Write an automated test expressing the desired behavior, edge case, or regression. Run the focused test and confirm that it fails for the expected reason.
2. **Green:** Implement the smallest production change that satisfies the new test. Run the focused test and full suite.
3. **Refactor:** Improve naming, component separation, formatting, or performance while keeping all tests green.
4. Open a PR with tests and implementation committed separately when practical. Explain the tested behavior, relevant failure modes, and verification.

Do not change tests merely to hide implementation bugs. Never merge a failing workflow.

## Test pyramid

- **Unit tests (Vitest):** money calculations, categorization, billing installments, authentication guards, domain services and edge cases.
- **API / repository contract tests (Vitest):** HTTP response status, serialization, authorization and tenant filters.
- **Database integration tests (implemented):** disposable PostgreSQL database, Prisma-backed user-scoped reads and database-level ownership constraints. Migration verification and concurrency/idempotency remain future work.
- **Component tests (Vitest + React Testing Library, jsdom):** forms, tables and live lists. Design system Selects do not render a native `<select>`: pick options with `chooseOption(user, combobox, label)` from `src/test/select.ts`.
- **E2E tests (Playwright, `e2e/`):** sign-in redirect, route protection and the critical finance flows, using a real database session instead of the Google OAuth handshake. Do not place real Google credentials in CI.

## Commands

```bash
npm test
npm run test:watch
npm run test:coverage
npm run test:integration # requires a disposable ec_finance_test PostgreSQL database
npm run test:e2e         # Playwright; see below
npm run lint
npm run typecheck
npm run build
```

The coverage gate (`vitest.config.ts`) measures `src/modules`, `src/lib` and `src/app/api`. Thresholds: **76% lines and statements, 84% functions, 83% branches**, a little below the measured values. Components (`src/components`) are not measured yet. Coverage percentage alone cannot prove security.

## Card invoice E2E

`e2e/cards-invoice.spec.ts` exercises a real database session, invoice pages and
payment/reconciliation APIs without performing Google OAuth. It covers imported
credits, explicit manual/import duplicate linking, purchases on either side of
closing day, open/closed invoices, partial payment, overpayment rejection, full
settlement and the resulting estimated card limit.

Start a disposable PostgreSQL database as described in [database testing](database-testing.md).
The fixture and Playwright server both use
`postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public`.
After installing dependencies and the Design System with `npm run setup:ds`, run:

```bash
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public" npm run db:generate
DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/ec_finance_test?schema=public" npm run db:deploy
npx playwright install chromium
npm run test:e2e -- e2e/cards-invoice.spec.ts
```

Locally, Playwright starts `npm run dev` on port 3100 (or reuses a server already
running there). In CI it runs `npm run build && npm run start` instead, so the
E2E suite exercises a production build, as deployed. To reproduce CI locally, set
`CI=1` (this also enables retries).

Use the Playwright-managed server, or an existing server configured with that same
database. Each execution creates its own user, session and card records and removes
them afterward. Historical and future invoice periods keep status assertions
independent of the current month.

## CI and PR checks

The GitHub Actions pipeline (`.github/workflows/ci.yml`) has three jobs on every PR: `build` (`npm ci`, Design System, Prisma Client, lint, coverage, typecheck and `next build`), `postgres-integration` (PostgreSQL 16 and the integration suite) and `browser-smoke` (migrations on a disposable database and the Playwright suite on a production build).

Unit tests still use mocks, while the integration job runs against a real disposable PostgreSQL instance. Review migration and deployment safeguards before handling production financial data. See [PostgreSQL integration tests](database-testing.md).

What the tests cannot check about accessibility (screen reader, keyboard in the main flow, zoom) is in the [accessibility checklist](accessibility-checklist.md).
