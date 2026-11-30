'use client';

import type { FormEvent } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

export function InvestmentCashflowForm({
    investmentId,
}: { investmentId: string }) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);

        await submit.run(async () => {
            await sendJson(`/api/investments/${encodeURIComponent(investmentId)}/cashflows`, {
                body: {
                    type: String(values.get('type')),
                    amountInCents: reaisInputToCents(String(values.get('amount')), {
                        invalid: 'Informe um valor válido.',
                        notPositive: 'Informe um valor maior que zero.',
                    }),
                    occurredAt: String(values.get('occurredAt')),
                },
                errorMessage: 'Não foi possível registrar o movimento.',
            });
            form.reset();
            return 'Movimento registrado.';
        });
    }

    return (
        <form onChange={submit.clear} className="finance-form" onSubmit={onSubmit}>
            <Select
                name="type"
                label="Movimento"
                options={[
                    { value: 'DEPOSIT', label: 'Aporte' },
                    { value: 'WITHDRAWAL', label: 'Resgate' },
                ]}
                defaultValue="DEPOSIT"
                required
            />
            <label>
                Valor (R$)
                <Input name="amount" inputMode="decimal" placeholder="100,00" required />
            </label>
            <label>
                Data do movimento
                <Input
                    name="occurredAt"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    required
                />
            </label>
            <Button type="submit" disabled={submit.pending}>Registrar movimento</Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
