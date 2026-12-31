# Total row in the tables

Status: approved on 2026-12-30
Type: feature

## Problem

After filtering a table (e.g. by category), nothing shows how much the rows found add up to.

## Rules and examples

The last line of the table sums its amount column for everything the filters found, and is there on every page. It says how many items it is about, so it is not taken for the total of the page on screen.

| Situation | Expected result |
| --- | --- |
| Expenses filtered by a category, 40 items in 2 pages | "Total de 40 despesas (todas as páginas)" on both pages |
| Everything fits in one page | "Total de 4 despesas" |
| Paid and pending together | Both are in the sum |
| Canceled expense, or income not received | Left out, and the line says how many |
| Investment without a balance | Left out, and the line says how many |
| Nothing found | No total line |

## In scope

Despesas, Entradas and Carteira de investimentos: they have filters, and the indicators above them do not follow those filters.

## Out of scope

- Faturas: the "Total das faturas" indicator already follows the filter.
- Invoice purchases: the total is already above, and the table has no filter.
- Budgets, goals, planning and reports: they already show totals, or the sum does not help.
- A line that floats while the page scrolls.
