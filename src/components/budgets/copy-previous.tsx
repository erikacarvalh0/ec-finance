'use client';

import { Button } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

/**
 * "Copiar limites do mês anterior": copies only the limits the month does not
 * have yet. The page shows the result next to its other messages.
 */
export function CopyPreviousMonthBudgets({
    targetPeriod,
    categoryCount,
    onSuccess,
    onError,
}: {
    targetPeriod: string;
    categoryCount?: number;
    onSuccess: (message: string) => void;
    onError: (message: string) => void;
}) {
    const submit = useSubmitAction();

    function copy() {
        onSuccess('');
        onError('');
        return submit.run(async () => {
            let result: { copied: number; found: number };
            try {
                const response = await sendJson('/api/budgets/copy-previous', {
                    body: { targetPeriod },
                    errorMessage: 'Não foi possível copiar os orçamentos.',
                    preferApiError: false,
                });
                result = await response.json();
            } catch (caught) {
                onError(caught instanceof Error ? caught.message : 'Não foi possível copiar os orçamentos.');
                return;
            }
            onSuccess(
                `${result.copied} orçamento(s) copiado(s). ${Math.max(0, result.found - result.copied)} ignorado(s). ${categoryCount === undefined ? '' : Math.max(0, categoryCount - result.found) + ' sem origem disponível.'} Limites já configurados foram preservados.`,
            );
        });
    }

    return (
        <Button type="button" variant="secondary" onClick={copy} disabled={submit.pending}>
            Copiar limites do mês anterior
        </Button>
    );
}
