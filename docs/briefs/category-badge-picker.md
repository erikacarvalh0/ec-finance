# Change a category by clicking on it

Status: approved on 2026-12-30
Type: feature

## Problem

Changing one category takes opening the row's menu and the whole edit form.

## Rules and examples

Clicking on a row's category opens the list of categories, with "Sem categoria". Picking one saves it.

| Situation | Expected result |
| --- | --- |
| "Mercado", one-off, from Outros to Alimentação | Changes at once; totals and filters follow |
| "Luz", recurring since October, changed in December | October and November keep theirs; it changes from December on |
| A purchase in installments | Changes in every installment |
| Table filtered by "Outros", changed to "Alimentação" | The row leaves the list |
| Same category, Esc or a click outside | Nothing changes |
| It cannot be saved | The old category comes back, with an error message |

## Decisions

- It is in Despesas, Entradas and the invoice page. A recurring income changes in every month, as in its bulk change.
- The bulk change of expenses follows the same rule. It used to change the months before too.

## Out of scope

- Creating a category from the list.
- The type of an investment, and the badges of Orçamentos.

## Done when

- [x] Tests cover each row of the table
- [x] Checked on a phone; Prettier, ESLint, types and the full e2e suite pass
