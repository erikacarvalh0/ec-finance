import { calculateMoneyWeightedReturn } from '@/modules/investments/money-weighted-return';
import { calculateInvestmentSimpleReturn } from '@/modules/investments/percentage-return';
import { summarizeInvestmentPerformance } from '@/modules/investments/performance';
import { calculateTimeWeightedReturn } from '@/modules/investments/time-weighted-return';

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
                : `R$ ${(Number(performance.currentBalanceInCents) / 100).toFixed(2)}`}</p>
            <p>Ganho ou perda estimado: {performance.estimatedGainInCents === null
                ? 'Informe saldos em ao menos duas datas diferentes'
                : `R$ ${(Number(performance.estimatedGainInCents) / 100).toFixed(2)}`}</p>
            <p>Rentabilidade percentual: {percentageReturn.percentage === null
                ? 'Indisponível'
                : `${percentageReturn.percentage.toFixed(2)}%`}</p>
            <p>Rentabilidade TWR: {twr.percentage === null
                ? 'Indisponível (faltam avaliações nas datas dos aportes/resgates ou dados válidos)'
                : `${twr.percentage.toFixed(2)}%`}</p>
            <p>Rentabilidade MWR/XIRR anualizada: {mwr.percentage === null
                ? 'Indisponível (datas, saldos ou fluxo sem solução válida)'
                : `${mwr.percentage.toFixed(2)}%`}</p>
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
