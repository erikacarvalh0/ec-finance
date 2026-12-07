'use client';

import type { FormEvent } from 'react';
import { Button, Input } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { centsToReaisInput, reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import { usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

/** Row of the budget table (see BudgetOverview). */
type BudgetCategoryRow = { id: string; order: string; name: string; spent: string; limit: null; simulated: null };

export function NewCategoryForm() {
    const submit = useSubmitAction();
    const pushCategories = usePushLiveItems<BudgetCategoryRow>(LIVE_LISTS.budgetCategories);

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;

        await submit.run(async () => {
            const values = new FormData(form);
            const response = await sendJson('/api/categories', {
                body: { name: String(values.get('name')) },
                errorMessage: 'Não foi possível cadastrar a categoria.',
            });
            // Shown in the budget table right away, sorted by name like the page (see live-list).
            const created = (await response.json().catch(() => null)) as {
                category?: { id: string; name: string };
            } | null;
            if (created?.category)
                pushCategories([
                    {
                        id: created.category.id,
                        order: created.category.name,
                        name: created.category.name,
                        spent: '0',
                        limit: null,
                        simulated: null,
                    },
                ]);
            form.reset();
            return 'Categoria criada.';
        });
    }

    return (
        <form onChange={submit.clear} className="finance-form" onSubmit={onSubmit}>
            <label>
                Nova categoria
                <Input name="name" placeholder="Mercado" maxLength={100} required />
            </label>
            <Button type="submit" disabled={submit.pending}>
                Adicionar categoria
            </Button>
            <span role="status">{submit.error}</span>
            <FormFeedback message={submit.success} />
        </form>
    );
}

export function BudgetLimitForm({
    categoryId,
    period,
    currentLimitInCents,
}: {
    categoryId: string;
    period: string;
    currentLimitInCents: string | null;
}) {
    const submit = useSubmitAction();

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const values = new FormData(event.currentTarget);

        await submit.run(async () => {
            await sendJson('/api/budgets', {
                method: 'PUT',
                body: {
                    categoryId,
                    period,
                    limitInCents: reaisInputToCents(String(values.get('limit')), {
                        invalid: 'Informe um valor válido com até duas casas decimais.',
                        notPositive: 'O limite deve ser maior que zero.',
                    }),
                },
                errorMessage: 'Não foi possível atualizar o limite.',
            });
            return 'Limite atualizado.';
        });
    }

    return (
        <form onChange={submit.clear} className="finance-form" onSubmit={onSubmit}>
            <label>
                Limite mensal (R$)
                <Input
                    name="limit"
                    inputMode="decimal"
                    defaultValue={currentLimitInCents ? centsToReaisInput(currentLimitInCents) : ''}
                    placeholder="500,00"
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
