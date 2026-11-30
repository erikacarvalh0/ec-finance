'use client';

import { useState } from 'react';
import { parseReaisToCents } from '@/lib/money';
import { projectGoalContributions } from '@/modules/goals/projection';

export function GoalContributionProjection({
    targetInCents,
    savedInCents,
}: {
    targetInCents: string;
    savedInCents: string;
}) {
    const [monthly, setMonthly] = useState('0');
    const monthlyCents = parseReaisToCents(monthly);
    const valid = monthlyCents !== null && monthlyCents.toString().length <= 18;
    const projection = valid
        ? projectGoalContributions(
            BigInt(targetInCents),
            BigInt(savedInCents),
            monthlyCents,
        )
        : null;

    return (
        <section aria-label="Simulação de contribuições">
            <h3>Simular contribuições</h3>
            <label>
                Aporte mensal (R$)
                <input
                    type="text"
                    inputMode="decimal"
                    value={monthly}
                    onChange={(event) => setMonthly(event.target.value)}
                    aria-invalid={!valid}
                />
            </label>
            {!valid ? (
                <p role="alert">Informe um valor não negativo em reais, com até duas casas decimais.</p>
            ) : projection?.months === 0 ? (
                <p>Meta já atingida.</p>
            ) : projection?.reached ? (
                <p>Prazo estimado: {projection.months} mês(es).</p>
            ) : (
                <p>Sem aporte mensal positivo, não há previsão de conclusão.</p>
            )}
            <p>Simulação sem rendimentos ou inflação; aportes no fim de cada mês. Não altera sua meta.</p>
        </section>
    );
}
