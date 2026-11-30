import { calculateMoneyWeightedReturn } from '@/modules/investments/money-weighted-return';
import { calculateInvestmentSimpleReturn } from '@/modules/investments/percentage-return';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { calculateTimeWeightedReturn } from '@/modules/investments/time-weighted-return';
import { formatCurrency } from '@/lib/money';

const percentage = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Formats a percentage value such as 12.345 as "12,35%". */
function formatPercentage(value: number): string {
    return `${percentage.format(value)}%`;
}

type Snapshots = Parameters<typeof summarizeInvestmentPerformance>[0];
type Cashflows = Parameters<typeof summarizeInvestmentPerformance>[1];

/** Estimated result and return rates of one investment since its first valuation. */
export function InvestmentPerformance({
    snapshots,
    cashflows,
}: {
    snapshots: Snapshots;
    cashflows: Cashflows;
}) {
    const performance = summarizeInvestmentPerformance(snapshots, cashflows);
    const percentageReturn = calculateInvestmentSimpleReturn(snapshots, cashflows);
    const twr = calculateTimeWeightedReturn(snapshots, cashflows);
    const mwr = calculateMoneyWeightedReturn(snapshots, cashflows);

    return (
        <div>
            <h3>Resultado estimado desde o primeiro saldo</h3>
            <p>Saldo mais recente: {performance.currentBalanceInCents === null
                ? 'Sem avaliação'
                : formatCurrency(BigInt(performance.currentBalanceInCents))}</p>
            <p>Ganho ou perda estimado: {performance.estimatedGainInCents === null
                ? 'Informe saldos em ao menos duas datas diferentes'
                : formatCurrency(BigInt(performance.estimatedGainInCents))}</p>
            <p>Rentabilidade percentual: {percentageReturn.percentage === null
                ? 'Indisponível'
                : formatPercentage(percentageReturn.percentage)}</p>
            <p>Rentabilidade TWR: {twr.percentage === null
                ? 'Indisponível (faltam avaliações nas datas dos aportes/resgates ou dados válidos)'
                : formatPercentage(twr.percentage)}</p>
            <p>Rentabilidade MWR/XIRR anualizada: {mwr.percentage === null
                ? 'Indisponível (datas, saldos ou fluxo sem solução válida)'
                : formatPercentage(mwr.percentage)}</p>
            <p>TWR encadeia os retornos entre fluxos externos; MWR considera as datas e valores dos aportes e resgates. Avaliações são manuais e não representam rentabilidade garantida.</p>
            {percentageReturn.method === 'UNAVAILABLE_EXTERNAL_CASHFLOWS' && (
                <p>Há aportes ou resgates no período. O percentual exige cálculo por TWR ou MWR.</p>
            )}
            {percentageReturn.method === 'SIMPLE_RETURN' && (
                <p>Retorno simples entre avaliações, sem aportes ou resgates no intervalo.</p>
            )}
        </div>
    );
}
