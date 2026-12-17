# Components

## Folder and file names

- Components are grouped **by domain** in kebab-case folders: `budgets/`,
  `cards/`, `dashboard/`, `finance/`, `goals/`.
- Cross-cutting pieces live in `layout/` (app shell) and `shared/`
  (hooks used by several domains).
- `ecds-v1/` wraps the design system (`@erikacarvalho/design-system`). Import
  `Button`, `Card`, `Input` and `Select` from `@/components/ecds-v1/compat`.
- File names are kebab-case and match the main export
  (`month-selector.tsx` exports `MonthSelector`). A file may export a few small
  closely related components (e.g. `finance/forms.tsx`).
- Tests sit next to the component: `month-selector.test.tsx`.
- Styles: global classes in `src/app/globals.css`; component-only styles in
  a CSS module next to the file (`page-header/index.module.css`). Avoid
  inline `style`, except for values computed from data (e.g. bar heights).

## Server vs client

Components are server components by default. Add `'use client'` only when
the component needs state, effects, browser APIs, event handlers or a
client-only design-system component.

## Forms and mutations

Client forms that call the API use:

- `useSubmitAction()` from `shared/use-submit-action.ts` for the pending
  state, the `role="status"` message and `router.refresh()` after success;
- `sendJson()` from `@/lib/send-json` for the request and error message;
- `@/lib/money` to parse reais typed by the user (`reaisInputToCents`) and
  to format cents (`formatCurrency`, `centsToReaisInput`).

Keep payloads and user-facing messages in the component itself.

## Data

Pages check the session and load data through functions in `src/modules`;
components receive plain props and do not query the database.
