import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { formatMonth, formatPercent } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { monthsToAverage, type MonthRange } from '@/lib/month-range';
import type { ExpenseTableRecord } from '@/modules/expenses/table-history';

const LABEL = 'Indicadores de despesas';

/** `sum` over `count` months, rounded to the cent. */
function averageOf(sum: bigint, count: number) {
    const half = BigInt(Math.floor(count / 2));
    return (sum + (sum < BigInt(0) ? -half : half)) / BigInt(count);
}

/** The month on screen, the last of `report` (six months). */
export function MonthIndicators({ report }: { report: readonly { expenseInCents: bigint }[] }) {
    const [previous, total] = report.slice(-2).map((item) => item.expenseInCents);
    const average = averageOf(
        report.reduce((sum, item) => sum + item.expenseInCents, BigInt(0)),
        report.length,
    );
    const variation = previous === BigInt(0) ? null : Number(total - previous) / Number(previous);
    return (
        <IndicatorGrid label={LABEL}>
            <IndicatorCard title="Total do mês" value={formatCurrency(total)} icon="expense" />
            <IndicatorCard
                title="Média mensal"
                value={formatCurrency(average)}
                icon="average"
                detail="Últimos 6 meses"
            />
            <IndicatorCard
                title="Variação"
                value={variation === null ? '—' : formatPercent(variation, { signed: true })}
                icon="variation"
                tone={variation === null || variation === 0 ? undefined : variation > 0 ? 'negative' : 'positive'}
                detail={variation === null ? 'Sem base de comparação' : 'Versus mês anterior'}
            />
        </IndicatorGrid>
    );
}

/** Several months: what the filters found in them. */
export function PeriodIndicators({ range, found }: { range: MonthRange; found: readonly ExpenseTableRecord[] }) {
    const counted = found.filter(({ entry }) => entry.status !== 'CANCELED');
    const total = counted.reduce((sum, { entry }) => sum + entry.effectiveAmountInCents, BigInt(0));
    const months = monthsToAverage(
        range,
        counted.map(({ month }) => month),
    );
    return (
        <IndicatorGrid label={LABEL}>
            <IndicatorCard
                title="Total encontrado"
                value={formatCurrency(total)}
                icon="expense"
                detail={`${formatMonth(range.from, 'short')} a ${formatMonth(range.to, 'short')}`}
            />
            <IndicatorCard
                title="Média por mês"
                value={months ? formatCurrency(averageOf(total, months.count)) : '—'}
                icon="average"
                detail={months ? `Desde ${formatMonth(months.from, 'short')}` : 'Nada encontrado'}
            />
            <IndicatorCard title="Lançamentos" value={counted.length} icon="calendar" detail="Com os filtros atuais" />
        </IndicatorGrid>
    );
}
