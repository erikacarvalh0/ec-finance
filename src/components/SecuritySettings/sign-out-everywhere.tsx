'use client';

import { useState } from 'react';
import { signOut } from 'next-auth/react';
import { Button } from '@/components/ecds-v1/compat';
import { sendJson } from '@/lib/send-json';
import styles from './index.module.css';

const ERROR = 'Não foi possível sair dos aparelhos. Tente de novo.';

/** Ends the user's sessions on every device, then goes to the sign-in page. */
export function SignOutEverywhere() {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    async function submit() {
        setBusy(true);
        setError('');
        try {
            await sendJson('/api/account/sessions', { method: 'DELETE', errorMessage: ERROR, preferApiError: false });
            // This session is gone too; signing out clears its cookie.
            await signOut({ redirectTo: '/sign-in' });
        } catch {
            setError(ERROR);
            setBusy(false);
        }
    }

    return (
        <div className={styles['security-settings__sessions']}>
            <p>
                Perdeu um aparelho ou entrou em um computador que não é seu? Saia de todos de uma vez. Você vai precisar
                entrar de novo em cada um, inclusive neste.
            </p>
            <p role="alert" className={styles['security-settings__error']}>
                {error}
            </p>
            <Button variant="secondary" type="button" disabled={busy} onClick={() => void submit()}>
                {busy ? 'Saindo…' : 'Sair de todos os aparelhos'}
            </Button>
        </div>
    );
}
