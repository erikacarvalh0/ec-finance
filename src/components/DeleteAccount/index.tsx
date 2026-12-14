'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { Button } from '@/components/ecds-v1/compat';
import { AppDialog } from '@/components/app-dialog';
import { DELETE_ACCOUNT_CONFIRMATION } from '@/modules/settings/account';
import styles from './index.module.css';

const INPUT_ID = 'delete-account-confirmation';

/**
 * Settings card body that deletes the account. The dialog asks the user to type
 * the confirmation word; once the server deletes everything, the user is signed
 * out and sent to the sign-in page.
 */
export function DeleteAccount() {
    const [open, setOpen] = useState(false);

    return (
        <div className={styles['delete-account']}>
            <p>
                Exclui permanentemente seu perfil e todos os seus dados: despesas, entradas, cartões e faturas,
                categorias, investimentos, orçamentos e metas. Esta ação não pode ser desfeita.
            </p>
            <div className={styles['delete-account__actions']}>
                <Button variant="danger" type="button" onClick={() => setOpen(true)}>
                    Excluir conta
                </Button>
            </div>
            {open ? <DeleteAccountDialog onClose={() => setOpen(false)} /> : null}
        </div>
    );
}

function DeleteAccountDialog({ onClose }: { onClose: () => void }) {
    const [typed, setTyped] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const confirmed = typed.trim().toUpperCase() === DELETE_ACCOUNT_CONFIRMATION;

    async function confirm() {
        if (!confirmed || busy) return;
        setBusy(true);
        setError('');
        try {
            const response = await fetch('/api/account', {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ confirmation: DELETE_ACCOUNT_CONFIRMATION }),
            });
            if (!response.ok) throw new Error();
            // The session went with the account; signing out clears its cookie.
            await signOut({ redirectTo: '/sign-in' });
        } catch {
            setError('Não foi possível excluir a conta. Tente de novo.');
            setBusy(false);
        }
    }

    return (
        <AppDialog title="Excluir conta" onClose={onClose} busy={busy} initialFocus={`#${INPUT_ID}`}>
            <form
                className={styles['delete-account__dialog']}
                onSubmit={(event) => {
                    event.preventDefault();
                    void confirm();
                }}
            >
                <p>
                    Todos os seus dados serão apagados agora e não poderão ser recuperados. Para confirmar, digite{' '}
                    <strong>{DELETE_ACCOUNT_CONFIRMATION}</strong> abaixo.
                </p>
                <label htmlFor={INPUT_ID}>Confirmação</label>
                <input
                    id={INPUT_ID}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    autoComplete="off"
                    disabled={busy}
                />
                <p role="alert" className={styles['delete-account__error']}>
                    {error}
                </p>
                <div className={styles['delete-account__actions']}>
                    <Button variant="secondary" type="button" disabled={busy} onClick={onClose}>
                        Cancelar
                    </Button>
                    <Button variant="danger" type="submit" disabled={!confirmed || busy}>
                        {busy ? 'Excluindo…' : 'Excluir conta permanentemente'}
                    </Button>
                </div>
            </form>
        </AppDialog>
    );
}
