# See expenses and incomes over several months

Status: approved on 2026-12-31
Type: feature

## Problem

Despesas shows one month at a time, so "everything I spent on streaming" or "on iFood" has no answer. Entradas opens with every month, but lists a monthly salary once, so its total is not what was received.

## Rules and examples

The "Mês" filter becomes "Período". Today is in December 2026.

| Option | Months |
| --- | --- |
| Um mês (default) | The month picked, as before |
| Este ano | January to December 2026 |
| Últimos 12 meses | January to December 2026 |
| Últimos 5 anos | January 2022 to December 2026 |
| Personalizado | "De" and "Até", at most 5 years |

| Situation | Expected result |
| --- | --- |
| Últimos 5 anos, category Streaming, Netflix of R$ 40 since September | 4 rows, R$ 160 |
| Últimos 5 anos, search "ifood" | Every order of every invoice, and the total |
| Personalizado, June to August, Netflix of R$ 40 | 3 rows, R$ 120 |
| A purchase in 10 installments since October, last 12 months | 3 rows |
| A month canceled | Shows as Cancelada, out of the total |
| A refund | Negative, taken off the total |
| "De" after "Até", or more than 5 years | The screen says so and does not apply the filter |
| "Até" in a future month | Includes expected installments and recurring ones, as that month does today |
| Changing a row's category | Applies from that row's month on |
| Salary of R$ 5,000 since October, last 12 months | 3 rows in Entradas, R$ 15,000 |

## Decisions

- Months, not days: a card purchase counts in its invoice's month.
- Over several months, the newest come first, and the cards at the top show the total found, the average per month and how many there are. Pending ones count, as in one month.
- The average goes from the first month found to the end of the period, future months only if something was found in them.
- Entradas opens in the current month, like Despesas.
- No migration.

## Out of scope

- Searching expenses and incomes together; exporting the result.
- A longer period in Relatórios.

## Plan

1. Despesas.
2. Entradas.

## Done when

- [x] Tests cover each row of the tables
- [x] Checked on a phone, and with 5 years of expenses
- [x] Prettier, ESLint, types and the full e2e suite pass
