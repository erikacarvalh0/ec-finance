# EC Finance

> **Stack:** Next.js 16, React 19, TypeScript, Prisma, PostgreSQL, Auth.js, Zod,
> Vitest, Playwright

## Overview

A personal finance app for tracking expenses, incomes, credit cards, investments and
goals, with a forward-looking cashflow view. It is live at
[finance.erikacarvalho.dev](https://finance.erikacarvalho.dev), with Google sign-in and
each user's data kept separate. The interface is in Brazilian Portuguese.

It is also where I study AI-assisted development: how to plan work for coding agents and
keep what they deliver reliable.

![Visão geral: the month's balance, cash flow and spending by category](docs/images/overview.png)

|                                                                                             |                                                                                                   |
| ------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **Planning:** past months and the next ones, with what is already registered                | **Card invoices:** purchases, installments and payments, by hand or imported from the bank's file |
| ![Planejamento: chart of incomes and expenses by month](docs/images/forecast.png)           | ![A card's invoice with its total, balance and purchases](docs/images/invoice.png)                |
| **Budgets:** a monthly limit for each category                                              | **Investments:** portfolio evolution and distribution                                             |
| ![Orçamentos: spending against the limit of each category](docs/images/budgets.png)         | ![Investimentos: evolution and distribution of the portfolio](docs/images/investments.png)        |

On a phone, tables become cards and the menu stays at hand:

<img src="docs/images/phone-overview.png" width="260" alt="Visão geral on a phone"> <img src="docs/images/phone-expenses.png" width="260" alt="Despesas on a phone, one card per expense">

<sub>Invented data. To take the screenshots again, see [scripts/readme-screenshots.mjs](scripts/readme-screenshots.mjs).</sub>

## How it was built

I defined the requirements, scope and priorities, and directed AI coding agents that
implemented them. The process is what keeps the result reliable:

- **Clear scope per task.** Work is split into small pull requests, each with one goal.
- **Human review.** I review and merge every pull request and decide when to release.
- **Automated checks.** CI runs lint, formatting, types, unit tests with minimum coverage,
  PostgreSQL integration tests and Playwright browser tests.
- **Separate environments.** Changes go to staging first, then to production
  ([branching and releases](docs/branching.md)).
- **Parallel workstreams.** One refactoring split four kinds of tech debt (non-atomic
  writes, string-based errors, tooling and duplicated front-end code) across several
  agents, one per workstream, with a defined merge order.

## Highlights

- **A hard bug, solved at the root.** Income lists stopped updating on about half of
  production refreshes while CI stayed green. The investigation reproduced it in a
  production build and counted React commits to find the cause. Upgrading to Next.js 16
  fixed it, and browser tests in CI now run against a production build
  ([#276](https://github.com/erikacarvalh0/ec-finance/pull/276)).
- **Built on my own design system**,
  [@erikacarvalho/design-system](https://github.com/erikacarvalh0/erikacarvalho-ds-v1).

Open Finance is not connected: records are entered by hand or imported from files.

## Run locally

Requirements: Node.js 22+, npm, Git, PostgreSQL, and a Google OAuth application.

```bash
npm install
npm run setup:ds
cp .env.example .env
# Set DATABASE_URL, AUTH_SECRET, AUTH_GOOGLE_ID and AUTH_GOOGLE_SECRET.
npm run db:generate
npm run db:deploy
npm run dev
```

In the Google OAuth app, use `http://localhost:3000/api/auth/callback/google` as the development callback URL.

## Validate

```bash
npm run db:generate
npm run test:coverage
# Integration tests require a separate ec_finance_test PostgreSQL database.
# See docs/database-testing.md for configuration.
npm run typecheck
npm run build
```

CI runs lint, the formatting check, unit tests with coverage, typecheck and the Next.js build. Separate jobs run the integration tests against a temporary PostgreSQL database and the Playwright browser tests. CI does not test the real Google OAuth handshake.

## Test-driven development

All new features and bug fixes must follow **red → green → refactor**. See [Testing strategy](docs/testing.md). Run `npm run test:watch` while developing and `npm run test:coverage` before opening a PR. The CI enforces coverage thresholds for security-sensitive modules.

## Persisted finance APIs

Authenticated endpoints:

- `GET /api/categories` — list your own categories.
- `POST /api/categories` — create a category with JSON body `{ "name": "Groceries" }`.
- `GET /api/transactions` — list your own recent transactions.
- `POST /api/transactions` — create a manual transaction with a card you own, using a positive string `amountInCents`, an ISO timestamp and optional `categoryId`.

Before first use, run `npm run db:deploy` against a new PostgreSQL database. Do not apply the initial migration to an already-populated database without an explicit baseline plan. See [database testing](docs/database-testing.md).

## Finance tracking

- `/expenses` — manual expenses with payment method, type, optional date and installments.
- `/incomes` — salary, recurring or other income.
- `/investments` — named investments, valuation history and a line chart.
- Dashboard — current-month fixed expenses and explicit credit-card fixed classification.

See [Finance tracking modules](docs/finance-tracking.md) for recurrence rules, valuation semantics, ownership boundaries and limitations.

## Forward-looking cashflow

The dashboard and `/forecast` show six months of projected installments, fixed expenses and recurring income. Projections are not confirmed charges or bank balances. See [Monthly cashflow forecast](docs/cashflow-forecast.md).

## Payment reconciliation

The `/forecast` page lets authenticated users mark an individual installment or recurring income as pending, paid/received or canceled. Settled occurrences can record their actual amount, and the dashboard distinguishes realized from pending totals. Original schedules remain unchanged. See [Forecast reconciliation](docs/forecast-reconciliation.md).

## Record editing and overdue tracking

Expenses and incomes support editing, and recurring records can be ended on a chosen date without deleting prior payments. The dashboard highlights overdue pending expenses. See [editing and overdue tracking](docs/record-editing.md).

## Credit card invoices

Visit `/cards` to register credit cards, configure closing and due days and inspect monthly invoices. Card invoices include recorded purchases and installments from manual credit expenses attached to a card, with explicit manual-import duplicate linking. See [Credit card invoices](docs/credit-card-invoices.md).

## Invoice payments

Card invoice detail pages support manual full or partial payments, invoice status and the remaining balance. Payments are guarded by user ownership, idempotency keys and serialized PostgreSQL transactions. See [Invoice payment tracking](docs/invoice-payments.md).

## Monthly budgets and categories

Use `/budgets` to create categories, configure monthly category limits and view spending thresholds. Manual expenses can be assigned to an owned category. See [Monthly budgets](docs/monthly-budgets.md) for calculation rules and limitations.

## Design System

The app consumes `@erikacarvalho/design-system` components from [erikacarvalho-ds-v1](https://github.com/erikacarvalh0/erikacarvalho-ds-v1). The package is built by `npm run setup:ds` from a pinned upstream Git commit. It has not been published to a package registry yet.

## Architecture and security

- [Branching and releases](docs/branching.md)
- [Staging migrations](docs/staging-migrations-workflow.md) and [production migrations](docs/production-migrations-workflow.md)
- [Testing strategy](docs/testing.md)
- [Authentication and tenant isolation](docs/authentication.md)
- [PostgreSQL integration tests](docs/database-testing.md)
- [Security baseline](docs/security.md)
- [Design System integration](docs/design-system.md)

## Conventions

All commits and PR descriptions are written in English. Commits follow Conventional Commits and Gitmoji.

```text
feat(auth): :sparkles: add database-backed sign in
test(auth): :white_check_mark: verify tenant scope
fix(ui): :bug: correct dashboard layout
```
