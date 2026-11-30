'use client';

import type { FormEvent } from 'react';
import { Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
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
                    amountInCents: String(data.get('amountInCents')),
                },
                errorMessage: 'Não foi possível registrar a movimentação.',
                preferApiError: false,
            });
            form.reset();
            return 'Movimentação registrada.';
        });
    }

    return (
        <form onSubmit={onSubmit} className="finance-form">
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
            <label>Valor em centavos
                <input name="amountInCents" inputMode="numeric" pattern="[1-9][0-9]*" required />
            </label>
            <button type="submit" disabled={submit.pending}>Registrar</button>
            <span role="status">{submit.message}</span>
        </form>
    );
}
