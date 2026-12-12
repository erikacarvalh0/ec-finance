'use client';
import { FormFeedback } from '@/components/FormFeedback';
import { type FormEvent } from 'react';

import { Button, Input } from '@/components/ecds-v1/compat';
import { unwrapActionResult } from '@/lib/action-result';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { addInvestmentSnapshotAction } from '@/app/(app)/investments/[id]/actions';
import { snapshotItem } from '@/app/(app)/investments/[id]/rows';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { toCents, submitJson, useFeedback } from './form-utils';
export { ExpenseForm } from '@/components/ExpenseForm';
export { IncomeForm } from './income-form';

export function InvestmentForm({ investmentId }: { investmentId?: string }) {
    const feedback = useFeedback(
        investmentId ? 'Saldo do investimento atualizado com sucesso.' : 'Investimento cadastrado com sucesso.',
    );
    const pushSnapshots = usePushLiveItems<LiveRow>(LIVE_LISTS.investmentSnapshots(investmentId ?? ''));

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await feedback.save(
            async () => {
                if (investmentId) {
                    // The action revalidates the page and returns the new valuation, shown right away.
                    pushSnapshots(
                        unwrapActionResult(
                            await addInvestmentSnapshotAction(investmentId, {
                                amountInCents: toCents(String(data.get('amount'))),
                                recordedAt: String(data.get('date')),
                            }),
                            'Não foi possível atualizar o saldo.',
                        ).map((snapshot) => snapshotItem(investmentId, snapshot)),
                    );
                } else {
                    await submitJson('/api/investments', {
                        name: String(data.get('name')),
                    });
                }

                form.reset();
            },
            { refresh: investmentId ? 'action' : true },
        );
    }

    return (
        <form onChange={feedback.clear} onSubmit={onSubmit} className="finance-form">
            {investmentId ? (
                <>
                    <label>
                        Valor atualizado (R$)
                        <Input name="amount" inputMode="decimal" required />
                    </label>
                    <label>
                        Data da atualização
                        <Input name="date" type="date" required />
                    </label>
                </>
            ) : (
                <label>
                    Nome do investimento
                    <Input name="name" placeholder="Caixinha" required />
                </label>
            )}
            <Button type="submit" disabled={feedback.saving}>
                {investmentId ? 'Registrar saldo atualizado' : 'Criar investimento'}
            </Button>
            <p role="status">{feedback.error}</p>
            <FormFeedback message={feedback.success} />
        </form>
    );
}

/**
 * Marks an imported card transaction as a fixed expense. Future imports from
 * the same merchant on this card are marked too (see fixed-expenses-service).
 */
export function MarkFixedButton({ transactionId, description }: { transactionId: string; description: string }) {
    const feedback = useFeedback('Marcada como fixa.');

    return (
        <div>
            <Button
                size="sm"
                variant="secondary"
                disabled={feedback.saving}
                aria-label={`Marcar ${description} como despesa fixa`}
                onClick={() =>
                    feedback.save(() => submitJson(`/api/transactions/${encodeURIComponent(transactionId)}/fixed`, {}))
                }
            >
                Marcar como fixa
            </Button>
            <span role="status">{feedback.message}</span>
        </div>
    );
}
