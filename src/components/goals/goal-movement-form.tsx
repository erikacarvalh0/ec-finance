'use client';

import type { FormEvent } from 'react';
import { FormFeedback } from '@/components/FormFeedback';
import { Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

export function GoalMovementForm({ goalId }: { goalId: string }) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await submit.run(async () => {
            await sendJson(`/api/goals/${encodeURIComponent(goalId)}/movements`, {
                body: {
                    type: String(data.get('type')),
                    amountInCents: reaisInputToCents(String(data.get('amount') ?? ''), {
                        invalid: 'Informe um valor válido, com até duas casas decimais.',
                        notPositive: 'Informe um valor maior que zero.',
                    }),
                },
                errorMessage: 'Não foi possível registrar a movimentação.',
                preferApiError: false,
            });
            form.reset();
            return 'Movimentação registrada.';
        });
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
            <label>Valor (R$)
                <input name="amount" inputMode="decimal" placeholder="100,00" required />
            </label>
            <button type="submit" disabled={submit.pending}>Registrar</button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
