# Automatic debits paid on their own

Status: approved on 2026-12-30
Type: feature

## Problem

An expense paid by automatic debit has to be marked as paid by hand every month, although the bank pays it on its due date.

## Rules and examples

"Luz", R$ 160, automatic debit, due on the 10th.

| Situation | Expected result |
| --- | --- |
| December 9th | Pending |
| December 10th on (time in Brazil) | Paid |
| Earlier months with no mark | Paid |
| Paid before the due date | Paid, as marked by hand |
| That early payment is undone | Pending until the due date, then paid |
| The debit failed: marked as pending after the due date | Stays pending until marked as paid |
| Removed from one month | Stays canceled, also when it already shows as paid |
| That month is restored | Paid if the due date has passed |
| In December, changed to Pix | Months it already paid stay paid; later ones wait to be marked |
| Installments by automatic debit | Each one is paid on its own due date |

## Out of scope

- Checking with the bank that the debit happened.
- "Débito" and "Pix" expenses, and card invoices.

## Decisions

- The month ledger computes it from today's date: no scheduled job, no writes and no migration. Every total comes from the ledger, so all screens agree.
- Only changing the payment method writes marks, since the months already debited are no longer computed.

## Done when

- [x] Tests cover each row of the table
- [x] Prettier, ESLint, types and the full e2e suite pass
