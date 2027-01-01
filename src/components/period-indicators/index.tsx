import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { formatMonth } from '@/lib/format';
import { formatCurrency } from '@/lib/money';
import { monthsToAverage, type MonthRange } from '@/lib/month-range';

/** `sum` over `count` months, rounded to the cent. */
export function averageOf(sum: bigint, count: number) {
    const half = BigInt(Math.floor(count / 2));
    return (sum + (sum < BigInt(0) ? -half : half)) / BigInt(count);
}

/** What the filters found over several months, at the top of Despesas and Entradas. */
export function PeriodIndicators({
    label,
    icon,
    range,
    totalInCents,
    months,
}: {
    label: string;
    icon: 'expense' | 'income';
    range: MonthRange;
    totalInCents: bigint;
    /** The month (YYYY-MM) of each entry in the total. */
    months: readonly string[];
}) {
    const averaged = monthsToAverage(range, months);
    return (
        <IndicatorGrid label={label}>
            <IndicatorCard
                title="Total encontrado"
                value={formatCurrency(totalInCents)}
                icon={icon}
                detail={`${formatMonth(range.from, 'short')} a ${formatMonth(range.to, 'short')}`}
            />
            <IndicatorCard
                title="Média por mês"
                value={averaged ? formatCurrency(averageOf(totalInCents, averaged.count)) : '—'}
                icon="average"
                detail={averaged ? `Desde ${formatMonth(averaged.from, 'short')}` : 'Nada encontrado'}
            />
            <IndicatorCard title="Lançamentos" value={months.length} icon="calendar" detail="Com os filtros atuais" />
        </IndicatorGrid>
    );
}
