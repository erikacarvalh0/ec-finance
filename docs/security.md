# Security design gate

Prototype only, no real financial accounts.

Before processing production data: authenticate users server-side, authorize each query using verified user identity, add cross-tenant tests, encrypt bank tokens, validate webhook signatures, support consent revocation and retention under LGPD, and implement audit logs, rate limits and monitoring.

## Content Security Policy

`src/proxy.ts` sends an enforced `Content-Security-Policy` with a per-request nonce on every page (production builds only; see `contentSecurityPolicy` in `src/lib/security-headers.ts`). Pages must render per request so their scripts carry the nonce; that is why `src/app/not-found.tsx` calls `connection()`. `e2e/csp.spec.ts` visits every page, a 404 and the Google sign-in redirect, and fails on any violation: run it before adding a third-party script, style, font or connection. Vercel preview tools (the toolbar from vercel.live) are blocked by this policy.

## Request limits and origin

- `requireCurrentUserId` counts each API request and Server Action per user (`src/lib/rate-limit.ts`): 300 a minute, and 20 a minute for reading invoice files. Above that the answer is 429 with `Retry-After`. The count is in the `RequestCount` table; if it cannot be written, the request goes on and `"event":"rate_limit.failure"` is logged. Pages and requests without a session are not counted.
- `src/proxy.ts` answers 403 to API writes sent by pages of other sites (`src/lib/request-origin.ts`). Server Actions and Auth.js routes have their own check.
- `src/lib/account-limits.ts` caps how many records of each kind an account holds (20,000 expenses, 5,000 incomes and so on), so that no account can fill the database. A service that creates records calls `requireRoom` first; above the cap the API answers 409.
- `src/lib/auth/signup-limit.ts` allows 20 new accounts a day per network address (IPv6: per /64). Accounts that already exist are never counted or blocked. Only an HMAC of the address is stored, deleted from the next day on.

## Invoice files

Every uploaded invoice is untrusted. `readInvoice` (`src/modules/transactions/read-invoice.ts`) identifies it by its first bytes and caps its size, what a spreadsheet unpacks to, and the pages, text, columns and lines it goes through, so that a crafted file cannot hold the server. Formulas, macros, links and scripts are never evaluated. The file and the password of a protected PDF exist only in memory during the request: do not log, store or return them. `read-invoice.test.ts` and the route's tests cover these rules.

## Server error logs

`src/instrumentation.ts` writes one JSON line per unhandled server error (`"event":"request_error"`) to the Vercel runtime logs: digest, method, route pattern, route type and a truncated message, with no ids, query strings, headers or cookies. The error screens (`src/app/(app)/error.tsx`, `src/app/global-error.tsx`) show the same digest as "Código do erro", so a reported code can be searched in the logs (Vercel dashboard → project → Logs, filter by the code).

Prisma errors that would quote the refused record are rewritten in `src/lib/prisma.ts` (`src/lib/database-error.ts`): the log says which operation, argument or constraint failed, without the values.
