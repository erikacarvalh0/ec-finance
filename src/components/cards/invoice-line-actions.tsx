'use client';

import { RowActions } from '@/components/row-actions';
import { sendJson } from '@/lib/send-json';
import { useFeedback } from '@/components/finance/form-utils';
import kit from '@/components/form-kit/fields.module.css';

/**
 * Row menu of an imported invoice line: marks it as a fixed expense, or takes
 * the mark off again. Either way it stays one charge on this invoice.
 */
export function InvoiceLineActions({
    expenseId,
    description,
    fixed,
}: {
    expenseId: string;
    description: string;
    fixed: boolean;
}) {
    const feedback = useFeedback(fixed ? 'Marcada como variável.' : 'Marcada como fixa.');

    return (
        <>
            <RowActions
                label={`Ações de ${description}`}
                items={[
                    {
                        label: fixed ? 'Desmarcar como fixa' : 'Marcar como despesa fixa',
                        disabled: feedback.saving,
                        onSelect: () =>
                            feedback.save(async () => {
                                await sendJson(`/api/expenses/${encodeURIComponent(expenseId)}/fixed`, {
                                    method: fixed ? 'DELETE' : 'POST',
                                    errorMessage: 'Não foi possível salvar os dados.',
                                });
                            }),
                    },
                ]}
            />
            <span role="status" className={feedback.error ? kit.error : 'visually-hidden'}>
                {feedback.message}
            </span>
        </>
    );
}
