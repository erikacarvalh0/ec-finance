'use client';

import { useState, type ReactNode } from 'react';
import { Button } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { sendJson } from '@/lib/send-json';
import styles from './expense-archive-button.module.css';
import { useUpdateLiveItems } from '@/components/live-list';
import { expenseRows, LIVE_LISTS } from '@/components/live-list/keys';

export function ExpenseArchiveButton({
    id,
    archived,
    direct = false,
    onSuccess,
    leading,
}: {
    id: string;
    archived: boolean;
    direct?: boolean;
    onSuccess?: () => void;
    /** Shown left of the button (a link such as "Ver fatura"). */
    leading?: ReactNode;
}) {
    const [confirming, setConfirming] = useState(direct);
    const submit = useSubmitAction();
    const updateExpenses = useUpdateLiveItems(LIVE_LISTS.expenses);
    const saving = submit.pending;

    function updateArchive() {
        return submit.run(async () => {
            await sendJson(`/api/expenses/${encodeURIComponent(id)}/archive`, {
                method: 'PATCH',
                body: { archived: !archived },
                errorMessage: 'Não foi possível atualizar o arquivo.',
            });
            // Archiving or restoring moves it out of the list on screen.
            updateExpenses({ remove: [expenseRows(id)] });
            setConfirming(false);
            onSuccess?.();
            // Announced by the shared confirmation.
            return archived ? 'Despesa restaurada.' : 'Despesa arquivada.';
        });
    }

    function requestConfirmation() {
        setConfirming(true);
    }

    function cancelConfirmation() {
        setConfirming(false);
    }

    return (
        <div className={styles['expense-archive']}>
            {!direct && <hr className={styles['expense-archive__divider']} />}
            {!confirming ? (
                <div className={styles['expense-archive__actions']}>
                    {leading}
                    <Button
                        type="button"
                        variant="secondary"
                        className={styles['expense-archive__trigger']}
                        disabled={saving}
                        onClick={requestConfirmation}
                    >
                        {archived ? 'Restaurar' : 'Arquivar'}
                    </Button>
                </div>
            ) : (
                <div role="group" aria-label="Confirmar alteração de arquivamento">
                    {direct ? (
                        <p>
                            Você poderá consultar essa despesa na seção “Despesas Arquivadas” e poderá alterar
                            posteriormente.
                        </p>
                    ) : (
                        <h3 className={styles['expense-archive__title']}>
                            {archived ? 'Restaurar esta despesa?' : 'Arquivar esta despesa?'}
                        </h3>
                    )}
                    <div className={styles['expense-archive__actions']}>
                        {!direct && (
                            <Button
                                type="button"
                                variant="secondary"
                                className={styles['expense-archive__cancel']}
                                disabled={saving}
                                onClick={cancelConfirmation}
                            >
                                Cancelar
                            </Button>
                        )}
                        <Button type="button" disabled={saving} onClick={updateArchive}>
                            Confirmar
                        </Button>
                    </div>
                </div>
            )}
            <span role="status">{submit.error}</span>
        </div>
    );
}
