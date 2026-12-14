'use client';

import { Button } from '@/components/ecds-v1/compat';
import { FormFeedback } from '@/components/FormFeedback';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

export function CopyPreviousMonthBudgets({
    targetPeriod,
    categoryCount,
}: {
    targetPeriod: string;
    categoryCount?: number;
}) {
    const submit = useSubmitAction();

    function copy() {
        return submit.run(async () => {
            const response = await sendJson('/api/budgets/copy-previous', {
                body: { targetPeriod },
                errorMessage: 'Não foi possível copiar os orçamentos.',
                preferApiError: false,
            });
            const result: { copied: number; found: number } = await response.json();
            return `${result.copied} orçamento(s) copiado(s). ${Math.max(0, result.found - result.copied)} ignorado(s). ${categoryCount === undefined ? '' : Math.max(0, categoryCount - result.found) + ' sem origem disponível.'} Limites já configurados foram preservados.`;
        });
    }

    return (
        <div>
            <Button type="button" variant="secondary" size="sm" onClick={copy} disabled={submit.pending}>
                Copiar mês anterior
            </Button>
            <p role="status">{submit.error}</p>
            <FormFeedback message={submit.success} />
        </div>
    );
}
