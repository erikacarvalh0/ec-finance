import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import type { summarizeIncomes } from '@/modules/income/summary';
import { formatCurrency } from '@/lib/money';
import { formatPercent } from '@/lib/format';


export function IncomeSummary({ summary }: { summary: ReturnType<typeof summarizeIncomes> }) {
    const { total, average, variation } = summary;
    return (
        <IndicatorGrid label="Indicadores de entradas">
            <IndicatorCard
                title="Total do mês"
                value={formatCurrency(Number(total))}
                icon="income"
            />
            <IndicatorCard
                title="Média mensal"
                value={formatCurrency(Number(average))}
                icon="average"
                detail="Últimos 6 meses"
            />
            <IndicatorCard
                title="Variação"
                value={variation === null ? '—' : formatPercent(variation / 100, { signed: true })}
                icon="variation"
                tone={variation === null || variation === 0 ? undefined : variation > 0 ? 'positive' : 'negative'}
                detail={variation === null ? 'Sem base de comparação' : 'Versus mês anterior'}
            />
        </IndicatorGrid>
    );
}
