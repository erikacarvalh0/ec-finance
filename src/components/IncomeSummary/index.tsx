import { IndicatorCard, IndicatorGrid } from '@/components/IndicatorCard';
import type { summarizeIncomes } from '@/modules/income/summary';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });

export function IncomeSummary({ summary }: { summary: ReturnType<typeof summarizeIncomes> }) {
    const { total, average, variation } = summary;
    return (
        <IndicatorGrid label="Indicadores de entradas">
            <IndicatorCard
                title="Total do mês"
                value={currency.format(Number(total) / 100)}
                icon="income"
            />
            <IndicatorCard
                title="Média mensal"
                value={currency.format(Number(average) / 100)}
                icon="average"
                detail="Últimos 6 meses"
            />
            <IndicatorCard
                title="Variação"
                value={variation === null ? '—' : percent.format(variation / 100)}
                icon="variation"
                tone={variation === null || variation === 0 ? undefined : variation > 0 ? 'positive' : 'negative'}
                detail={variation === null ? 'Sem base de comparação' : 'Versus mês anterior'}
            />
        </IndicatorGrid>
    );
}
