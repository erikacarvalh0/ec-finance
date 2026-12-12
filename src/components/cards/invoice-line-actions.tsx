'use client';

import { RowActions } from '@/components/row-actions';
import { submitJson, useFeedback } from '@/components/finance/form-utils';
import kit from '@/components/form-kit/fields.module.css';

/**
 * Row menu of an imported invoice line. Marking it as fixed makes it count as a
 * fixed expense, and later imports of the same merchant come in already marked.
 */
export function InvoiceLineActions({ transactionId, description }: { transactionId: string; description: string }) {
    const feedback = useFeedback('Marcada como fixa.');

    return (
        <>
            <RowActions
                label={`Ações de ${description}`}
                items={[
                    {
                        label: 'Marcar como despesa fixa',
                        disabled: feedback.saving,
                        onSelect: () =>
                            feedback.save(() =>
                                submitJson(`/api/transactions/${encodeURIComponent(transactionId)}/fixed`, {}),
                            ),
                    },
                ]}
            />
            <span role="status" className={feedback.error ? kit.error : 'visually-hidden'}>
                {feedback.message}
            </span>
        </>
    );
}
