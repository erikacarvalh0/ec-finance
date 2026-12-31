# Edit and archive an expense from a month on

Status: approved on 2026-12-30
Type: feature

## Problem

Any paid month blocks every edit of an expense, even its payment method. Archiving an expense removes all its months from the totals, paid ones included.

## Rules and examples: editing

"Luz", R$ 160, Pix, since October, with October to December paid. The edit applies from the month on screen on.

| Situation | Expected result |
| --- | --- |
| In December, change to automatic debit | October and November stay Pix. From December on it is automatic debit, and December stays paid |
| In December, change the amount to R$ 180 | October and November stay at R$ 160. From December on, R$ 180, already paid months included |
| In October (its first month), change anything | Every month changes, and paid months stay paid |
| A later month is canceled | It stays canceled |
| In December, change to a card with invoices | From December on it is paid through the invoice, and December's paid mark no longer applies |
| Installment or one-off purchase | The whole purchase is edited, and what was paid stays paid |

The "Data" field shows the edited month's date, and the form says from which month the changes apply.

## Rules and examples: archiving

Archiving applies from the month on screen on, never to the months before.

| Situation | Expected result |
| --- | --- |
| Archive in December | October and November stay in the list and in the totals. December on goes to the archived expenses |
| December was paid | It goes too: the rule includes the month it is archived in |
| Archive in October, its first month | Everything is archived |
| Restore later | December on comes back, with paid months still paid |
| A purchase in 10 installments, archived in the 3rd | Installments 1 and 2 stay. From the 3rd on they are archived, still numbered 3/10 to 10/10 |
| One-off expense | Archived whole |

The confirmation names the month. Expenses archived before this change stay as they are: restore and archive again from the right month to recover their history.

## Decisions

- The expense is split in two: the original ends in the month before, and a new one continues from the month. Recurring incomes already work this way.
- A new optional column, `Expense.startsOn`, is the first month the second part counts. It keeps the day (the 31st edited in February) and the installment numbers.

## Out of scope

- Editing incomes; archiving incomes, cards and investments.
- Automatic debits marked as paid on their own.

## Plan

1. Editing from a month on.
2. Archiving from a month on.

## Done when

- [x] Integration tests cover each row of the tables
- [x] e2e tests repeat both cases with "Luz"
- [x] Lint, types, Prettier and the full e2e suite pass
