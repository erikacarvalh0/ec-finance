'use client';

import { Button } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';

export function CopyPreviousMonthBudgets({ targetPeriod }: { targetPeriod: string }) {
    const submit = useSubmitAction();

    function copy() {
        return submit.run(async () => {
            const response = await sendJson('/api/budgets/copy-previous', {
                body: { targetPeriod },
                errorMessage: 'Não foi possível copiar os orçamentos.',
                preferApiError: false,
            });
            const result: { copied: number; found: number } = await response.json();
            return `${result.copied} orçamento(s) copiado(s). Limites já configurados foram preservados.`;
        });
    }

    return (
        <div>
            <Button type="button" onClick={copy} disabled={submit.pending}>
                Copiar limites do mês anterior
            </Button>
            <p role="status">{submit.message}</p>
        </div>
    );
}
