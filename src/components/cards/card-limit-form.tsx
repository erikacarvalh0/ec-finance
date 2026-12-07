'use client';

import type { FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

export function CardLimitForm({ cardId, currentLimit }: { cardId: string; currentLimit: string | null }) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);

        await submit.run(async () => {
            const creditLimitInCents = reaisInputToCents(String(values.get('amount') ?? ''), {
                invalid: 'Informe um valor válido com até duas casas decimais.',
                notPositive: 'O limite deve ser maior que zero.',
            });
            await sendJson(`/api/cards/${encodeURIComponent(cardId)}/limit`, {
                method: 'PATCH',
                body: { creditLimitInCents },
                errorMessage: 'Não foi possível salvar o limite.',
                preferApiError: false,
            });
            return 'Limite atualizado.';
        });
    }

    return (
        <form onChange={submit.clear} className="finance-form" onSubmit={onSubmit}>
            <label>
                Limite informado do cartão (R$)
                <Input
                    name="amount"
                    inputMode="decimal"
                    defaultValue={currentLimit ? centsToReaisInput(currentLimit) : ''}
                    required
                />
            </label>
            <Button size="sm" type="submit" disabled={submit.pending}>
                Salvar limite
            </Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
