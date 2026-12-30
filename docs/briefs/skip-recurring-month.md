# Remove a recurring expense from a single month

Status: approved on 2026-12-30
Type: feature

## Problem

A recurring expense (e.g. the gym) is sometimes not paid in one month. The only options were archiving it or ending the whole series, and both affect the other months.

## In scope

- Row action in Despesas, **"Remover deste mês"**, with a confirmation naming the expense and the month.
- On a canceled row, **"Restaurar neste mês"**, which makes it pending again.

## Out of scope

- Recurring expenses paid through a card invoice, installments, variable expenses and imported purchases.
- Removing several months at once.
- Incomes, which already have "Não recebida".

## Rules and examples

A gym plan of R$ 100, paid by Pix since October:

| Situation | Expected result |
| --- | --- |
| Remove it from December | December shows the row as "Cancelada" and its total drops by R$ 100. November and January do not change |
| Restore it in December | The row is "Pendente" again and the total rises by R$ 100 |
| December is already paid | The action is not offered: mark it as pending first |
| The gym is paid through a card invoice | The action is not offered |

## Decisions

- The removed month stays in the list as "Cancelada" instead of disappearing.
- "Editar" and "Arquivar" on a canceled row still apply to the whole series.

## Affected code and data

Uses the existing `CANCELED` occurrence status and `PATCH /api/forecast/expense/:id`. No migration, and no change to the ledger.

## Done when

- [x] Unit tests cover when each action is offered and what it sends
- [x] An e2e test removes one month, checks its total and the neighboring months, and restores it
- [x] The menu and the confirmation are checked at phone size
- [ ] Lint, types, Prettier and the full e2e suite pass
