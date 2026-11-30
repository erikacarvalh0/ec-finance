'use client';

import type { FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

export function FinancialGoalForm() {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await submit.run(async () => {
            await sendJson('/api/goals', {
                body: {
                    name: String(data.get('name') ?? ''),
                    targetInCents: String(data.get('targetInCents') ?? ''),
                    savedInCents: String(data.get('savedInCents') ?? ''),
                    ...(data.get('deadline') ? { deadline: String(data.get('deadline')) } : {}),
                },
                errorMessage: 'Não foi possível cadastrar a meta.',
                preferApiError: false,
            });
            form.reset();
            return 'Meta cadastrada.';
        });
    }

    return (
        <form onSubmit={onSubmit} className="finance-form">
            <label>Nome da meta<Input name="name" maxLength={100} required /></label>
            <label>Valor-alvo (centavos)<Input name="targetInCents" inputMode="numeric" pattern="[0-9]+" required /></label>
            <label>Valor já reservado (centavos)<Input name="savedInCents" inputMode="numeric" pattern="[0-9]+" defaultValue="0" required /></label>
            <label>Prazo opcional<Input name="deadline" type="date" /></label>
            <Button type="submit" disabled={submit.pending}>Criar meta</Button>
            <span role="status">{submit.message}</span>
        </form>
    );
}
