# Imported purchases: a category change reaches the next installments

Status: approved on 2026-12-31
Type: feature

## Problem

Each installment of an imported purchase is an expense of its own. Changing the category in September leaves October's as it was, and the next import copies October's.

## Rules and examples

"Sunglass", with installments 5/10 (August) to 8/10 (November) imported.

| Situation | Expected result |
| --- | --- |
| In September (6/10), change to Lazer | August stays. September, October and November are Lazer |
| In November (8/10), change to Lazer | Only November changes |
| October had another category, picked by hand | It changes too: the last choice counts |
| Another purchase in the same store, with another amount or number of installments | Stays |
| A subscription marked as fixed (Netflix) | Changes in that month and in the next ones already imported |
| One-off purchase | Only it changes |
| Import 9/10 after that | It comes as Lazer, even if a newer purchase in the store has another category |

It is the same purchase with the same card, store, number of installments and amount (some cents apart), and an installment number that follows the month. Two purchases alike in all of that change together.

## Decisions

- It applies to the category picker, the bulk change and the edit form.
- The bulk change reaches the next installments even when the checked one already has the category. This is how purchases changed before this feature are fixed.
- No migration.

## Out of scope

- Description and amount: they change only in that installment.
- A recurring expense already edited in a later month: a brief of its own.

## Done when

- [x] Tests cover each row of the table
- [x] Prettier, ESLint, types and the full e2e suite pass
