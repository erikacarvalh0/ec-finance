'use client';

import { useState } from 'react';
import { MoneyInput } from '@/components/form-kit/money-input';
import { ClientOnly } from '@/components/shared/client-only';
import kit from '@/components/form-kit/fields.module.css';
import { parseReaisToCents } from '@/lib/money';
import { projectGoalContributions } from '@/modules/goals/projection';

export function GoalContributionProjection({
    targetInCents,
    savedInCents,
}: {
    targetInCents: string;
    savedInCents: string;
}) {
    const [monthly, setMonthly] = useState('');
    const monthlyCents = monthly ? parseReaisToCents(monthly) : BigInt(0);
    const valid = monthlyCents !== null && monthlyCents.toString().length <= 18;
    const projection = valid
        ? projectGoalContributions(BigInt(targetInCents), BigInt(savedInCents), monthlyCents)
        : null;

    return (
        <section aria-label="Simulação de contribuições">
            <h3>Simular contribuições</h3>
            <div className={[kit.fields, kit.two].join(' ')}>
                <ClientOnly>
                    <MoneyInput
                        name="monthly"
                        label="Aporte mensal"
                        isRequired={false}
                        validate={undefined}
                        onValueChange={setMonthly}
                    />
                </ClientOnly>
                <p className={kit.hint} role="status">
                    {!valid
                        ? 'Informe um valor válido.'
                        : projection?.months === 0
                          ? 'Meta já atingida.'
                          : projection?.reached
                            ? `Prazo estimado: ${projection.months} mês(es).`
                            : 'Informe um aporte mensal para estimar o prazo.'}
                </p>
            </div>
            <p className={kit.hint}>
                Simulação sem rendimentos ou inflação; aportes no fim de cada mês. Não altera sua meta.
            </p>
        </section>
    );
}
