# Transaction import persistence

POST `/api/transactions/import` with an authenticated session, `cardId` and up to 500 `transactions` in the same format as the preview endpoint. The service verifies card ownership, rechecks existing provider IDs inside a Prisma transaction, rejects mismatched amounts, and uses the unique `(cardId, providerTransactionId)` constraint with `skipDuplicates` for concurrent import idempotency. It returns `importedCount` and `duplicateCount`.

This endpoint accepts user-submitted records, not trusted bank-sourced records. It does not obtain Open Finance consent or validate provider authenticity. It does not reconcile invoices. A real connector must associate external cards to owned cards and preserve provider transaction identity. The endpoint must be protected with standard session/CSRF safeguards and operational rate limits before public production rollout.

## Categories and the fixed mark

Each new purchase gets a suggested category (`src/modules/transactions/categorize.ts`), shown in the preview before anything is saved: the category of the user's most recent expense with the same description, then the one printed in the file (`category`, optional, only in some CSVs), then a built-in list of known stores and words. A suggested category the user does not have yet ("Streaming", "Lazer") is created on import. Unknown stores stay without a category. Nothing is sent to an external service.

A purchase also comes marked as fixed when the card's most recent purchase with the same description is (`isKnownFixed`, `src/modules/expenses/fixed.ts`).

One that repeats every month, like a subscription, is marked without the user doing anything (`findRecurring`, same file): at least three charges in a row, 25 to 36 days apart, with the same description, amount and category (one without a category matches any). Installments and refunds never count. `Expense.fixedByUser` records that the user marked or unmarked a purchase, so imports do not mark again what they unmarked. The response has `fixedCount` when some purchases came marked.

## Reading the file

`POST /api/transactions/import-file` reads an invoice from any bank with `readInvoice` (`src/modules/transactions/read-invoice.ts`). The format comes from the contents, never from the name or a choice of bank:

| Format | Reader | How it finds the charges |
| --- | --- | --- |
| PDF | `invoice-pdf.ts` | Lines with a date, a description and an amount, in one list or two side by side. Lists of the next invoices are left out. The year comes from the due date printed. |
| PDF from Nubank | `nubank-pdf.ts` | Its own reader, kept so that the ids of invoices already imported do not change. |
| XLSX, CSV | `invoice-table.ts` | Columns by their headings (date, description, and the amount or credit and debit), below any title. |
| OFX | `invoice-ofx.ts` | `STMTTRN` entries. |

`invoice-fields.ts` has what they share: dates, installments ("03/10", "Parcela 3 de 10", "PA/04"), and payments and refunds printed without a sign. `src/test/invoices.ts` has invented invoices laid out like those of each bank; add one there when a layout is not read right. Never commit a real statement.

Limits: 2 MB, 40 pages, 50,000 pieces of text in a PDF, 4 MB per file inside an XLSX, 500 charges. The file and the password of a protected PDF stay in memory during the request and are not stored or logged.

## Checks on the preview

The sum of the lines read is compared with the printed total. A payment of the previous invoice listed among the purchases is skipped and left out of that sum. Nubank moves the closing date a day or two each month, so a printed cycle that differs from the card's closing day is not reported by itself: only when purchases fall outside the invoice and another closing day fixes most of them.

A file without the total (most CSV and OFX) shows the sum of its lines, to compare by hand. The preview also lists the last four digits of the cards printed in the file, and the amount in the original currency when it is in the description, on the line below or in a column in dollars. Neither is saved.

## Store names

`cleanStoreName` (`src/modules/transactions/store-name.ts`) takes the payment processor off the description ("PG *LOJA" → "LOJA") and writes iFood's code as its name ("IFD*LOJA" → "iFood - LOJA"). The id of a purchase is made from the description **as printed**, so files already imported are still recognized. Category suggestions, fixed purchases and the forecast compare clean names, so older imports with the prefix still match.
