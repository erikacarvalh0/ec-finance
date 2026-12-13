import { describe, expect, it } from 'vitest';
import { formatAnnualCashflowCsv, formatCashflowCsv, parseAnnualExportYears } from './csv';

const month = (period: string, income: number, expense: number) => ({
    period,
    incomeInCents: BigInt(income),
    expenseInCents: BigInt(expense),
    netInCents: BigInt(income - expense),
});

describe('formatCashflowCsv', () => {
    it('writes the months as on the reports page, in Portuguese, with a total', () => {
        const csv = formatCashflowCsv([month('2026-11', 500000, 404149), month('2026-12', 0, 123456)]);
        expect(csv.split('\r\n')).toEqual([
            'Mês;Entradas;Despesas;Resultado',
            'novembro de 2026;R$ 5.000,00;R$ 4.041,49;R$ 958,51',
            'dezembro de 2026;R$ 0,00;R$ 1.234,56;-R$ 1.234,56',
            'Total;R$ 5.000,00;R$ 5.276,05;-R$ 276,05',
            '',
        ]);
    });

    it('writes a zero total for a period without records', () => {
        expect(formatCashflowCsv([])).toBe('Mês;Entradas;Despesas;Resultado\r\nTotal;R$ 0,00;R$ 0,00;R$ 0,00\r\n');
    });
});

describe('formatAnnualCashflowCsv', () => {
    it('writes one row per year', () => {
        const csv = formatAnnualCashflowCsv([
            {
                year: 2025,
                incomeInCents: BigInt(0),
                expenseInCents: BigInt(0),
                netInCents: BigInt(0),
                monthsWithRecords: 0,
            },
            {
                year: 2026,
                incomeInCents: BigInt(3100000),
                expenseInCents: BigInt(1167057),
                netInCents: BigInt(1932943),
                monthsWithRecords: 4,
            },
        ]);
        expect(csv.split('\r\n')).toEqual([
            'Ano;Entradas;Despesas;Resultado;Meses com registros',
            '2025;R$ 0,00;R$ 0,00;R$ 0,00;0',
            '2026;R$ 31.000,00;R$ 11.670,57;R$ 19.329,43;4',
            '',
        ]);
    });
});

describe('parseAnnualExportYears', () => {
    it('accepts up to three years in order', () => {
        expect(parseAnnualExportYears('2025', '2026')).toEqual({ first: 2025, last: 2026 });
        expect(() => parseAnnualExportYears('2026', '2025')).toThrow();
        expect(() => parseAnnualExportYears('2020', '2026')).toThrow();
        expect(() => parseAnnualExportYears('26', '2026')).toThrow();
    });
});
