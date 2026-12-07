'use client';

import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { Dialog } from '@erikacarvalho/react/Dialog';
import { FormFeedback } from '@/components/FormFeedback';
import { IncomeForm } from '@/components/finance/forms';
import { Button } from '@/components/ecds-v1/compat';

import styles from './index.module.css';

export function IncomeHeader({ categories }: { categories: Array<{ id: string; name: string }> }) {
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
            title.id = 'income-dialog-title';
            dialog.setAttribute('aria-labelledby', title.id);
        }

        dialog.querySelector('.dialog__close')?.setAttribute('aria-label', 'Fechar');
        dialog.querySelector<HTMLInputElement>('input[name="description"]')?.focus();

        function handleCancel(event: Event) {
            event.preventDefault();
            if (!dirty.current || window.confirm('Descartar alterações não salvas?')) {
                dirty.current = false;
                setOpen(false);
                requestAnimationFrame(() => trigger.current?.focus());
            }
        }

        function handleTab(event: KeyboardEvent) {
            if (event.key !== 'Tab') return;

            const focusable = Array.from(
                dialog!.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'),
            ).filter(
                (element) =>
                    element.tabIndex >= 0 &&
                    !element.matches(':disabled') &&
                    element.getClientRects().length > 0 &&
                    getComputedStyle(element).visibility === 'visible',
            );

            const first = focusable[0];
            const last = focusable[focusable.length - 1];

            if (!first || !last) return;

            if (event.shiftKey && document.activeElement === first) {
                event.preventDefault();
                last.focus();
            } else if (!event.shiftKey && document.activeElement === last) {
                event.preventDefault();
                first.focus();
            }
        }

        dialog.addEventListener('cancel', handleCancel);
        dialog.addEventListener('keydown', handleTab);

        return () => {
            dialog.removeEventListener('cancel', handleCancel);
            dialog.removeEventListener('keydown', handleTab);
        };
    }, [open]);

    return (
        <>
            <header className={styles['income-header']}>
                <div>
                    <h1>Entradas</h1>
                    <p>Registre e acompanhe todas as suas receitas.</p>
                </div>
                <Button
                    type="button"
                    className={styles['income-header__action']}
                    onClick={(event) => {
                        trigger.current = event.currentTarget;
                        setSuccess('');
                        setOpen(true);
                    }}
                >
                    Nova entrada
                </Button>
            </header>
            {open && (
                <div className={styles['income-dialog']} onClickCapture={handleCloseClick} ref={container}>
                    <Dialog
                        isOpen={open}
                        toggleDialog={requestClose}
                        title="Nova entrada"
                        icon={
                            <span className={styles['income-dialog__icon']} aria-hidden="true">
                                <svg
                                    width="28"
                                    height="28"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="2"
                                >
                                    <rect x="3" y="5" width="18" height="14" rx="2" />
                                    <path d="M12 8v8m-4-4h8" />
                                </svg>
                            </span>
                        }
                    >
                        <IncomeForm
                            categories={categories}
                            onSuccess={() => {
                                closeDialog();
                                setSuccess('Entrada registrada com sucesso.');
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
