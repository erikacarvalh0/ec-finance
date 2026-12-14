# Annual cashflow CSV export

The "Comparativo anual" card on the reports page has an "Exportar CSV" button that downloads the same rows as its table, through `/api/reports/annual?from=YYYY&to=YYYY` (at most three years). The route requires authentication, reuses the existing owner-scoped recorded monthly cashflow query and annual aggregation, excludes investment contributions from income and avoids linked card-expense duplication.

Like the period export (see `monthly-reports.md`), the file is written for spreadsheets set to Portuguese: `;` between columns, the headers `Ano;Entradas;Despesas;Resultado;Meses com registros`, and money formatted as on screen (`R$ 1.234,56`). It is a summary per year, not a transaction-level export. It is named `comparativo-anual-YYYY-YYYY.csv`, has a UTF-8 BOM, and is private and not cached.
