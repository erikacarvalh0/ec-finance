'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Dialog } from '@erikacarvalho/react/Dialog';
import { FormFeedback } from '@/components/FormFeedback';
import { ExpenseForm } from '@/components/ExpenseForm';
import { Button } from '@/components/ecds-v1/compat';

import headerStyles from '@/components/IncomeHeader/index.module.css';
import styles from './index.module.css';

export function ExpenseHeader({
    categories,
    cards,
}: {
    categories: Array<{ id: string; name: string }>;
    cards: Array<{ id: string; name: string }>;
}) {
    const [open, setOpen] = useState(false);
    const [success, setSuccess] = useState('');
    const container = useRef<HTMLDivElement>(null);
    const dirty = useRef(false);
    const trigger = useRef<HTMLButtonElement | null>(null);

    function closeDialog() {
        dirty.current = false;
        setOpen(false);
        requestAnimationFrame(() => trigger.current?.focus());
    }

    function requestClose() {
        if (!dirty.current || window.confirm('Descartar alterações não salvas?')) {
            closeDialog();
        }
    }

    function handleCloseClick(event: MouseEvent<HTMLDivElement>) {
        if (!(event.target instanceof Element) || !event.target.closest('.dialog__close')) return;

        event.preventDefault();
        event.stopPropagation();
        requestClose();
    }

    useEffect(() => {
        if (!open) return;

        const dialog = container.current?.querySelector('dialog');
        if (!dialog) return;

        const title = dialog.querySelector('h2');
        if (title) {
            title.id = 'expense-dialog-title';
            dialog.setAttribute('aria-labelledby', title.id);
        }

        dialog.querySelector('.dialog__close')?.setAttribute('aria-label', 'Fechar');

        function handleCancel(event: Event) {
            event.preventDefault();

            if (!dirty.current || window.confirm('Descartar alterações não salvas?')) {
                dirty.current = false;
                setOpen(false);
                requestAnimationFrame(() => trigger.current?.focus());
            }
        }

        dialog.addEventListener('cancel', handleCancel);

        return () => dialog.removeEventListener('cancel', handleCancel);
    }, [open]);

    return (
        <>
            <header className={headerStyles['income-header']}>
                <div>
                    <h1>Despesas</h1>
                    <p>Gerencie e acompanhe suas despesas.</p>
                </div>
                <Button
                    type="button"
                    className={headerStyles['income-header__action']}
                    onClick={(event) => {
                        trigger.current = event.currentTarget;
                        setSuccess('');
                        setOpen(true);
                    }}
                >
                    Nova despesa
                </Button>
            </header>
            {open && (
                <div className={styles['expense-dialog']} onClickCapture={handleCloseClick} ref={container}>
                    <Dialog
                        isOpen={open}
                        toggleDialog={requestClose}
                        title="Nova despesa"
                        icon={
                            <span className={styles['expense-dialog__icon']} aria-hidden="true">
                                <svg
                                    width="28"
                                    height="28"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <rect x="3" y="5" width="18" height="14" rx="2" />
                                    <path d="M8 12h8" />
                                </svg>
                            </span>
                        }
                    >
                        <p className={styles['expense-dialog__intro']}>
                            Registre uma nova despesa no seu controle financeiro.
                        </p>
                        <ExpenseForm
                            cards={cards}
                            categories={categories}
                            onSuccess={() => {
                                closeDialog();
                                setSuccess('Despesa registrada com sucesso.');
                            }}
                            onDirty={() => {
                                dirty.current = true;
                            }}
                        />
                    </Dialog>
                </div>
            )}
            <FormFeedback message={success} />
        </>
    );
}
