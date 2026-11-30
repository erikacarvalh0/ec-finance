'use client';

import { useState, type FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

export function InvestmentSnapshotEditor({
    investmentId,
    snapshot,
}: {
    investmentId: string;
    snapshot: { id: string; amountInCents: string; recordedAt: string };
}) {
    const [editing, setEditing] = useState(false);
    const submit = useSubmitAction();
    const endpoint = `/api/investments/${encodeURIComponent(investmentId)}/snapshots/${encodeURIComponent(snapshot.id)}`;

    async function save(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);

        await submit.run(async () => {
            await sendJson(endpoint, {
                method: 'PATCH',
                body: {
                    amountInCents: reaisInputToCents(String(values.get('amount')), {
                        invalid: 'Informe um valor válido.',
                    }),
                    recordedAt: String(values.get('date')),
                },
                errorMessage: 'Não foi possível corrigir o valor.',
                preferApiError: false,
            });
            setEditing(false);
            return 'Atualização corrigida.';
        });
    }

    async function remove() {
        if (!window.confirm('Excluir esta atualização de saldo?')) return;

        await submit.run(async () => {
            await sendJson(endpoint, {
                method: 'DELETE',
                errorMessage: 'Não foi possível excluir a atualização.',
                preferApiError: false,
            });
        });
    }

    return (
        <div>
            <Button type="button" size="sm" variant="secondary" onClick={() => setEditing(!editing)}>
                {editing ? 'Fechar edição' : 'Corrigir'}
            </Button>
            <Button type="button" size="sm" variant="secondary" disabled={submit.pending} onClick={remove}>
                Excluir
            </Button>
            {editing && (
                <form className="finance-form" onSubmit={save}>
                    <label>
                        Saldo atualizado (R$)
                        <Input
                            name="amount"
                            inputMode="decimal"
                            defaultValue={centsToReaisInput(snapshot.amountInCents)}
                            required
                        />
                    </label>
                    <label>
                        Data
                        <Input name="date" type="date" defaultValue={snapshot.recordedAt} required />
                    </label>
                    <Button type="submit" disabled={submit.pending}>Salvar correção</Button>
                </form>
            )}
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </div>
    );
}
