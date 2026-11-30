'use client';

import type { FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

export function EndRecurrenceForm({
    kind,
    id,
    currentDate,
}: {
    kind: 'expense' | 'income';
    id: string;
    currentDate: string;
}) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const endsOn = String(values.get('endsOn') ?? '');

        await submit.run(async () => {
            await sendJson(`/api/recurrences/${kind}/${encodeURIComponent(id)}/end`, {
                method: 'PATCH',
                body: { endsOn },
                errorMessage: 'Não foi possível encerrar.',
            });
            return 'Recorrência encerrada.';
        });
    }

    return (
        <form onSubmit={onSubmit} className="recurrence-end-form">
            <label>
                Encerrar recorrência em
                <Input
                    name="endsOn"
                    type="date"
                    defaultValue={currentDate}
                    required
                />
            </label>
            <Button type="submit" size="sm" disabled={submit.pending}>
                Encerrar
            </Button>
            <span role="status">{submit.message}</span>
        </form>
    );
}
