'use client';

import type { FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

type CardSettings = {
    id: string;
    name: string;
    closingDay: number | null;
    dueDay: number | null;
};

export function CardSettingsForm({ card }: { card?: CardSettings }) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const targetForm = event.currentTarget;
        const values = new FormData(targetForm);
        const payload = {
            ...(card ? {} : { name: String(values.get('name')) }),
            closingDay: Number(values.get('closingDay')),
            dueDay: Number(values.get('dueDay')),
        };

        await submit.run(async () => {
            await sendJson(card ? `/api/cards/${card.id}` : '/api/cards', {
                method: card ? 'PATCH' : 'POST',
                body: payload,
                errorMessage: 'Não foi possível salvar o cartão.',
            });
            if (!card) {
                targetForm.reset();
            }
            return 'Configurações salvas.';
        });
    }

    return (
        <form onChange={submit.clear} className="finance-form" onSubmit={onSubmit}>
            {!card && (
                <label>
                    Nome do cartão
                    <Input name="name" maxLength={100} required placeholder="Meu cartão" />
                </label>
            )}
            <label>
                Dia do fechamento
                <Input
                    name="closingDay"
                    type="number"
                    min={1}
                    max={31}
                    defaultValue={card?.closingDay ?? 10}
                    required
                />
            </label>
            <label>
                Dia do vencimento
                <Input name="dueDay" type="number" min={1} max={31} defaultValue={card?.dueDay ?? 20} required />
            </label>
            <Button type="submit" disabled={submit.pending}>
                {card ? 'Atualizar datas' : 'Adicionar cartão'}
            </Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
