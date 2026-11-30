import { formatCurrency } from '@/lib/money';

export type CashflowRow = {
    label: string;
    incomeInCents: bigint;
    expenseInCents: bigint;
    netInCents: bigint;
};

/** Income, expense and balance per period (month or year). */
export function CashflowTable({ periodLabel, rows }: { periodLabel: string; rows: CashflowRow[] }) {
    return (
        <div className="table-scroll">
            <table>
                <thead>
                    <tr><th>{periodLabel}</th><th>Receitas</th><th>Despesas</th><th>Saldo</th></tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.label}>
                            <td>{row.label}</td>
                            <td>{formatCurrency(row.incomeInCents)}</td>
                            <td>{formatCurrency(row.expenseInCents)}</td>
                            <td>{formatCurrency(row.netInCents)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
