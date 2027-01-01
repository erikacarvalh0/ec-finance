import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import { averageOf } from '@/components/period-indicators';
import { formatPercent } from '@/lib/format';
import { formatCurrency } from '@/lib/money';

const LABEL = 'Indicadores de despesas';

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
