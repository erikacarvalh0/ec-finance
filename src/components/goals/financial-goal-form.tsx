'use client';

import type { FormEvent } from 'react';
import { FormFeedback } from '@/components/FormFeedback';
import { Button, Input } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { createGoalAction } from '@/app/(app)/goals/actions';
import { goalItem } from '@/app/(app)/goals/rows';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

export function FinancialGoalForm() {
    const submit = useSubmitAction();
    const push = usePushLiveItems<LiveRow>(LIVE_LISTS.goals);

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await submit.run(
            async () => {
                const targetInCents = reaisInputToCents(String(data.get('target') ?? ''), {
                    invalid: 'Informe um valor válido, com até duas casas decimais.',
                    notPositive: 'Informe um valor-alvo maior que zero.',
                });
                const savedInCents = reaisInputToCents(String(data.get('saved') ?? ''), {
                    invalid: 'Informe um valor válido, com até duas casas decimais.',
                });
                const result = await createGoalAction({
                    name: String(data.get('name') ?? ''),
                    targetInCents,
                    savedInCents,
                    ...(data.get('deadline') ? { deadline: String(data.get('deadline')) } : {}),
                });
                if (!result.ok) throw new Error('Não foi possível cadastrar a meta.');
                // The action revalidates the page and returns the new goal, shown right away.
                push(result.data.map((goal) => goalItem(goal, [])));
                form.reset();
                return 'Meta cadastrada.';
            },
            { refresh: 'action' },
        );
    }

    return (
        <form onChange={submit.clear} onSubmit={onSubmit} className="finance-form">
            <label>
                Nome da meta
                <Input name="name" maxLength={100} required />
            </label>
            <label>
                Valor-alvo (R$)
                <Input name="target" inputMode="decimal" placeholder="1000,00" required />
            </label>
            <label>
                Valor já reservado (R$)
                <Input name="saved" inputMode="decimal" defaultValue="0" required />
            </label>
            <label>
                Prazo opcional
                <Input name="deadline" type="date" />
            </label>
            <Button type="submit" disabled={submit.pending}>
                Criar meta
            </Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}
