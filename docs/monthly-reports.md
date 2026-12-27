# Recorded monthly cashflow

The /reports page shows six months of recorded income and expenses, using UTC calendar months and exact integer cents. Recorded income and expense dates (or createdAt when null) determine month; card transactions use occurredAt. Explicitly linked manual card expenses are excluded to avoid duplicate purchases.

Salary and recurring income count in every month they repeat, until their end date, the same as on /incomes and in the forecast (see cashflow-forecast.md). Expenses still count once, on their date: the report does not repeat fixed expenses, distribute installments into later months, or include investments as salary. Forecasting and invoice views have distinct semantics. Every query is scoped to the authenticated user, with a maximum query range of 36 calendar months.

Initial scope: read-only comparison, chart and accessible totals. Category breakdown and exports follow separately.

## Category spending breakdown

The report includes the current UTC month's categorized spending, ranked by amount.
It reuses the owner-scoped budget expense and transaction aggregation, including explicit
manual/imported card purchase deduplication. The chart shows accessible progress bars and
exact currency amounts; uncategorized spending is excluded, so percentages reflect
**categorized expenses**, not all expenses. Categories without a positive total are omitted.

## Annual comparison

The reports page also compares the previous and current UTC calendar year. It queries 24 monthly recorded cashflow periods from the same authenticated user-scoped read path as the monthly comparison, and sums income, expenses and net cashflow using exact integer cents. The current year is year-to-date, not an annualized projection; a year with no records displays zero. Linked manual expenses remain excluded to prevent double-counting imported card purchases. Recurring future charges, installments projected to other months and investment transfers are not included.

## CSV export

The "Dados do período" card has an "Exportar CSV" button that downloads the same rows as its table: the applied months and category, through `/api/reports/cashflow?from=YYYY-MM&to=YYYY-MM[&category=…]` (the same 1–12 month range the page accepts). The route requires authentication and uses the existing owner-scoped report query, including linked expense deduplication. The file is written for spreadsheets set to Portuguese: `;` between columns, Portuguese headers (`Mês;Entradas;Despesas;Resultado`) and month names, money formatted as on screen (`R$ 1.234,56`, negative as `-R$ 1.234,56`) and a final `Total` row. It has a UTF-8 BOM and CRLF line endings, is named `relatorio-YYYY-MM-a-YYYY-MM.csv` (or `relatorio-YYYY-MM.csv` for one month), and is private and not cached.

## PDF export

"Exportar PDF", at the top of /reports, opens the browser's print dialog, which saves as PDF. There is no server-generated file. The print styles (`reports/print.css` and `@media print` in the modules of the components on the page) replace the menu, filters and buttons with a letterhead that shows the applied period, the category and when the data was read. The suggested file name is `Relatório financeiro YYYY-MM a YYYY-MM - Finance`. The page numbers in the footer need a browser that supports CSS page margin boxes.
