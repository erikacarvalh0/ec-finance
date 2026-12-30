'use client';

import { Button } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';
import styles from './index.module.css';

/** Confirms removing a recurring expense from one month only, or putting it back (`skipped`). */
export function ExpenseSkipMonth({
    id,
    month,
    skipped,
    onSuccess,
}: {
    id: string;
    month: string;
    skipped: boolean;
    onSuccess?: () => void;
}) {
    const submit = useSubmitAction();

    function save() {
        return submit.run(async () => {
            await sendJson(`/api/forecast/expense/${encodeURIComponent(id)}`, {
                method: 'PATCH',
                body: { month, status: skipped ? 'PENDING' : 'CANCELED' },
                errorMessage: 'Não foi possível atualizar a despesa deste mês.',
            });
            onSuccess?.();
            return skipped ? 'Despesa restaurada neste mês.' : 'Despesa removida deste mês.';
        });
    }

    return (
        <div>
            <p>
                {skipped
                    ? 'Ela voltará como pendente e contará no total deste mês. Os outros meses não mudam.'
                    : 'Ela ficará como cancelada e não contará no total deste mês. Os outros meses não mudam, e você poderá restaurá-la depois.'}
            </p>
            <div className={styles['expense-skip-month__actions']}>
                <Button type="button" disabled={submit.pending} onClick={save}>
                    Confirmar
                </Button>
            </div>
            <p role="status">{submit.error}</p>
        </div>
    );
}
