import { formatCurrency } from '@/lib/money';

type Month = { period: string; incomeInCents: bigint; expenseInCents: bigint };

/** Percentage of `value` relative to the tallest bar, as a CSS height. */
function barHeight(value: bigint, maximum: bigint) {
    return `${Number(value * BigInt(100) / maximum)}%`;
}

/**
 * Monthly income vs expense bars. Colors come from globals.css; the bar
 * height is data, so it is the only inline style.
 */
export function CashflowBars({ months }: { months: Month[] }) {
    const maximum = months.reduce((max, item) => {
        const value = item.incomeInCents > item.expenseInCents
            ? item.incomeInCents : item.expenseInCents;
        return value > max ? value : max;
    }, BigInt(1));

    return (
        <>
            <div className="cashflow-chart" role="img" aria-label="Gráfico comparativo mensal de receitas e despesas">
                {months.map((item) => (
                    <div key={item.period} className="cashflow-chart-month">
                        <div className="cashflow-chart-bars">
                            <div
                                className="cashflow-bar-income"
                                title={`Receitas: ${formatCurrency(item.incomeInCents)}`}
                                style={{ height: barHeight(item.incomeInCents, maximum) }}
                            />
                            <div
                                className="cashflow-bar-expense"
                                title={`Despesas: ${formatCurrency(item.expenseInCents)}`}
                                style={{ height: barHeight(item.expenseInCents, maximum) }}
                            />
                        </div>
                        <small>{item.period.slice(5)}</small>
                    </div>
                ))}
            </div>
            <p>Verde: receitas · Laranja: despesas</p>
        </>
    );
}
