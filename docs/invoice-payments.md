# Invoice payment tracking

Credit-card invoices are calculated from the recorded transactions and explicitly card-linked manual expenses. Users may register **manual invoice payments**, optionally in multiple installments, against a specific card and invoice billing period.

## Status model

- `OPEN`: no recorded payments and the invoice has not yet closed.
- `CLOSED`: no recorded payments and the invoice closing day has passed.
- `PARTIALLY_PAID`: one or more payments were recorded but a positive balance remains.
- `PAID`: recorded payments cover the calculated invoice total.

The remaining balance equals the calculated invoice total minus recorded payments, using integer cents. A zero-value invoice is not treated as a payment.

## Recording a payment

The authenticated user submits a positive amount, a payment date and a unique idempotency key. The server verifies card ownership, calculates the invoice from user-owned records, checks the unpaid amount, and persists the payment. Payment updates run inside a PostgreSQL **SERIALIZABLE** transaction to prevent concurrent requests from spending the same invoice balance. Serialization conflicts are returned as HTTP 409 and can be retried.

The unique key protects against duplicate submissions; the key is scoped to the user and card. A repeated request with the identical payload returns the existing payment; changing the amount or date with the same key is rejected. The UI preserves the same key for retries until a successful response.

## Payments found in an imported invoice

A Nubank invoice (PDF or CSV) prints the payments of the one before it. The readers return them apart from the purchases (`payments` in `ParsedInvoice`), and the import dialog asks `POST /api/cards/[id]/invoices/[period]/imported-payments` (read-only, `src/modules/cards/imported-payments.ts`) what they mean for the previous invoice of the card:

| Status | When | In the dialog |
|---|---|---|
| `SETTLES` | One payment, or all of them together, equals the balance | Checkbox "Marcar a fatura de … como paga", checked |
| `PARTIAL` | Less than the balance | Checkbox for a partial payment, unchecked |
| `EXCEEDS` | More than the balance: purchases are probably missing | Explanation only |
| `NO_INVOICE` | The previous invoice has no charges | Checkbox to show a notice on that month, checked |
| `RECORDED` | Already recorded, or the invoice is already paid | Explanation only |

On confirm, the dialog records them through the endpoint above, with an id made from the payment's date and amount as the idempotency key, so importing the file again never records them twice. A payment recorded by hand with the same amount counts as the same payment. When most purchases in the file belong to another invoice (wrong month picked), payments are ignored.

### An invoice paid but not imported

With `NO_INVOICE`, the payments are kept in `ImportedInvoicePayment` (`src/modules/cards/payment-notices.ts`) and the same notice (`PaymentNotices`) appears on the invoice's month in the overview, the expenses, the cards page and the invoice. It offers to:

- **Import the invoice.** The notice then offers to mark it as paid, with the same rules as the table above.
- **Record only the total** ("Registrar só o total"): one expense without category (`Expense.invoiceTotalFor`) plus the payments. It is never created on its own, since it would count twice with the purchases and it hides the categories. Importing the invoice later replaces it; its payments stay.
- **Dismiss it.** It comes back only if the user asks for it in another import.

Nothing marks a kept payment as used: it stops matching when an `InvoicePayment` with the same key exists, and the notice returns if that payment is deleted.

## Limitations

The user is declaring payments manually; this is **not a bank-verified card settlement**. Issuers can correct a statement after the user records a payment. If underlying invoice charges change, the recorded payments might exceed the recalculated total; the summary returns the difference as `overpaidInCents` and the invoice page warns about it, so the user can fix the purchases or the payments. This phase does not add refunds, chargebacks, late fees, automatic reconciliation, card limits, editing/deleting payment history or settlement against bank-account debits.

The payment table uses a composite card/user foreign key, positive-amount check, period-format check and unique idempotency key constraint. Run the reviewed migration through `npm run db:deploy` after backup and standard review.
