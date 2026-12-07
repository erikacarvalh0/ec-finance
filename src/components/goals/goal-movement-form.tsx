'use client';

import type { FormEvent } from 'react';
import { FormFeedback } from '@/components/FormFeedback';
import { Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { addGoalMovementAction } from '@/app/(app)/goals/actions';
import { goalMovementItem } from '@/app/(app)/goals/movement-item';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

export function GoalMovementForm({ goalId }: { goalId: string }) {
    const submit = useSubmitAction();
    const push = usePushLiveItems<LiveRow>(LIVE_LISTS.goalMovements(goalId));

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await submit.run(
            async () => {
                const result = await addGoalMovementAction(goalId, {
                    type: String(data.get('type')),
                    amountInCents: reaisInputToCents(String(data.get('amount') ?? ''), {
                        invalid: 'Informe um valor válido, com até duas casas decimais.',
                        notPositive: 'Informe um valor maior que zero.',
                    }),
                });
                if (!result.ok) throw new Error('Não foi possível registrar a movimentação.');
                // The action revalidates the page (totals) and returns the new movement, shown right away.
                push(result.data.map(goalMovementItem));
                form.reset();
                return 'Movimentação registrada.';
            },
            { refresh: 'action' },
        );
    }

    return (
        <form onChange={submit.clear} onSubmit={onSubmit} className="finance-form">
            <Select
                name="type"
                label="Movimentação"
                options={[
                    { value: 'DEPOSIT', label: 'Aporte' },
                    { value: 'WITHDRAWAL', label: 'Retirada' },
                ]}
                defaultValue="DEPOSIT"
                required
            />
            <label>
                Valor (R$)
                <input name="amount" inputMode="decimal" placeholder="100,00" required />
            </label>
            <button type="submit" disabled={submit.pending}>
                Registrar
            </button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
