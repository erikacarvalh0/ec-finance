# Architecture

## Technical direction

Start with a modular monolith: Next.js App Router, domain modules, PostgreSQL/Prisma later, a provider adapter for Open Finance, and background jobs for sync.

## Security boundary

User registration and real financial data are intentionally disabled in the first scaffold. Every future query must derive ownership from a verified server session, never a client-provided user id. Add authorization tests before connecting accounts.

## Shared rules

Write each of these rules once and import it:

- `src/lib/period.ts`: months (`YYYY-MM`) and calendar dates, always UTC midnight.
- `src/lib/money.ts`: parsing, limits and formatting of amounts in cents.
- `src/modules/cards/invoice.ts` and `cycles.ts`: which invoice a purchase falls in, and when it closes and is due.
- `requireOwnedCategory` and `requireOwnedCard` (`ownership.ts` in each module): the record exists and belongs to the user.
- `src/modules/transactions/import-input.ts`: the purchases accepted by the import and by its preview.

## Design system

UI components come from `@erikacarvalho/design-system` ([erikacarvalho-ds-v1](https://github.com/erikacarvalh0/erikacarvalho-ds-v1)), installed from a pinned commit by `npm run setup:ds`. Project adapters live in `src/components/ecds-v1`. Fix component bugs and gaps upstream, then bump the pin. See [Design System integration](design-system.md).
