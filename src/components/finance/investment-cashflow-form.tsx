'use client';

import { currentDate } from '@/lib/local-date';
import type { FormEvent } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { addInvestmentCashflowAction } from '@/app/(app)/investments/[id]/actions';
import { cashflowItem } from '@/app/(app)/investments/[id]/rows';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

export function InvestmentCashflowForm({ investmentId }: { investmentId: string }) {
    const submit = useSubmitAction();
    const pushCashflows = usePushLiveItems<LiveRow>(LIVE_LISTS.investmentCashflows(investmentId));

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);

        await submit.run(
            async () => {
                const result = await addInvestmentCashflowAction(investmentId, {
                    type: String(values.get('type')),
                    amountInCents: reaisInputToCents(String(values.get('amount')), {
                        invalid: 'Informe um valor válido.',
                        notPositive: 'Informe um valor maior que zero.',
                    }),
                    occurredAt: String(values.get('occurredAt')),
                });
                if (!result.ok) throw new Error('Não foi possível registrar o movimento.');
                // The action revalidates the page and returns the new movement, shown right away.
                pushCashflows(result.data.map(cashflowItem));
                form.reset();
                return 'Movimento registrado.';
            },
            { refresh: 'action' },
        );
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
                <Input name="occurredAt" type="date" defaultValue={currentDate()} required />
            </label>
            <Button type="submit" disabled={submit.pending}>
                Registrar movimento
            </Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
