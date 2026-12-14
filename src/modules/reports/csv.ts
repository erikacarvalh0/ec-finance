import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import type { MonthlyRecordedCashflow } from './annual';

/*
 * Report CSVs for spreadsheets set to Portuguese: ";" between columns, money as
 * on screen ("R$ 1.234,56"), headers and month names in Portuguese.
 */
const money = (cents: bigint) => formatCurrency(cents).replace(/\s/g, ' ');
const cell = (value: string) => (/[;"\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);
const line = (cells: string[]) => cells.map(cell).join(';') + '\r\n';

type Totals = { incomeInCents: bigint; expenseInCents: bigint; netInCents: bigint };
const amounts = (row: Totals) => [money(row.incomeInCents), money(row.expenseInCents), money(row.netInCents)];

function sum(rows: Totals[]): Totals {
    const zero = BigInt(0);
    return rows.reduce(
        (total, row) => ({
            incomeInCents: total.incomeInCents + row.incomeInCents,
            expenseInCents: total.expenseInCents + row.expenseInCents,
            netInCents: total.netInCents + row.netInCents,
        }),
        { incomeInCents: zero, expenseInCents: zero, netInCents: zero },
    );
}

/** "Dados do período": one row per month and the total, as in the table on the reports page. */
export function formatCashflowCsv(months: MonthlyRecordedCashflow[]) {
    return (
        line(['Mês', 'Entradas', 'Despesas', 'Resultado']) +
        months.map((month) => line([formatMonth(month.period), ...amounts(month)])).join('') +
        line(['Total', ...amounts(sum(months))])
    );
}

/** "Comparativo anual": one row per year, as in the table on the reports page. */
export function formatAnnualCashflowCsv(years: (Totals & { year: number; monthsWithRecords: number })[]) {
    return (
        line(['Ano', 'Entradas', 'Despesas', 'Resultado', 'Meses com registros']) +
        years.map((row) => line([String(row.year), ...amounts(row), String(row.monthsWithRecords)])).join('')
    );
}

/** The first and last year of the annual export ("2025", "2026"), at most three years apart. */
export function parseAnnualExportYears(from: string, to: string) {
    if (!/^[1-9]\d{3}$/.test(from) || !/^[1-9]\d{3}$/.test(to)) throw new Error('Invalid annual export years');
    const first = Number(from);
    const last = Number(to);
    if (last < first || last - first > 2) throw new Error('Invalid annual export years');
    return { first, last };
}

/** Download headers for a report CSV (UTF-8 with BOM, so spreadsheets read the accents). */
export function csvResponse(csv: string, filename: string) {
    return new Response('﻿' + csv, {
        headers: {
            'Content-Type': 'text/csv; charset=utf-8',
            'Content-Disposition': `attachment; filename="${filename}"`,
            'Cache-Control': 'private, no-store',
            'X-Content-Type-Options': 'nosniff',
        },
    });
}
