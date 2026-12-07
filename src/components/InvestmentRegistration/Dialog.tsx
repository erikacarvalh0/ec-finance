'use client';
import { useRef } from 'react';
import { Button } from '@/components/ecds-v1/compat';
import { InvestmentRegistration } from './index';
import styles from './dialog.module.css';

export function InvestmentRegistrationDialog({ institutions }: { institutions: string[] }) {
    const dialog = useRef<HTMLDialogElement>(null);
    return (
        <>
            <Button type="button" onClick={() => dialog.current?.showModal()}>
                Novo investimento
            </Button>
            <dialog ref={dialog} className={styles.dialog} aria-labelledby="investment-registration-title">
                <header>
                    <h2 id="investment-registration-title">Novo investimento</h2>
                    <button type="button" aria-label="Fechar" onClick={() => dialog.current?.close()}>
                        ×
                    </button>
                </header>
                <InvestmentRegistration institutions={institutions} onSuccess={() => dialog.current?.close()} />
            </dialog>
        </>
    );
}
