'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ecds-v1/compat';
import { FormFeedback, useFormConfirmation } from '@/components/FormFeedback';
import { useUpdateLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { RowActions } from '@/components/row-actions';
import { refreshServerData } from '@/components/server-render/watchdog';
import kit from '@/components/form-kit/fields.module.css';
import {
    ArchiveInvestmentDialog,
    CashflowDialog,
    InvestmentDialog,
    SnapshotDialog,
    type InvestmentSummary,
} from './investment-dialogs';
import styles from './investment-actions.module.css';

type Dialog = 'snapshot' | 'cashflow' | 'edit' | 'archive' | null;

/**
 * The dialogs an investment opens from its menu or buttons, and the
 * confirmation shown after one saves.
 */
function useInvestmentDialogs(investment: InvestmentSummary) {
    const [open, setOpen] = useState<Dialog>(null);
    const confirmation = useFormConfirmation();
    // Menu items are gone once a dialog opens: focus returns to the "…" button.
    const returnFocusRef = useRef<HTMLElement | null>(null);
    const close = () => setOpen(null);
    const props = { investment, onClose: close, onSaved: confirmation.confirm, returnFocusTo: returnFocusRef };

    const dialogs = (
        <>
            {open === 'snapshot' && <SnapshotDialog {...props} />}
            {open === 'cashflow' && <CashflowDialog {...props} />}
            {open === 'edit' && <InvestmentDialog {...props} />}
            {open === 'archive' && <ArchiveInvestmentDialog {...props} />}
            <FormFeedback message={confirmation.message} />
        </>
    );
    return {
        dialogs,
        /** `from`: the menu button to focus on close (the menu item is gone by then). */
        open: (dialog: Exclude<Dialog, null>, from: HTMLElement | null = null) => {
            returnFocusRef.current = from;
            confirmation.clear();
            setOpen(dialog);
        },
    };
}

/** The "…" menu of a portfolio row: the same menu the expense table uses. */
export function InvestmentRowActions({ investment }: { investment: InvestmentSummary }) {
    const router = useRouter();
    const wrapper = useRef<HTMLDivElement>(null);
    const { dialogs, open } = useInvestmentDialogs(investment);
    const openFromMenu = (dialog: Parameters<typeof open>[0]) =>
        open(dialog, wrapper.current?.querySelector('button') ?? null);

    return (
        <div ref={wrapper} className={styles.row}>
            <RowActions
                label={`Ações de ${investment.name}`}
                items={[
                    { label: 'Ver detalhes', onSelect: () => router.push('/investments/' + investment.id) },
                    { label: 'Atualizar saldo', onSelect: () => openFromMenu('snapshot') },
                    { label: 'Registrar movimentação', onSelect: () => openFromMenu('cashflow') },
                    { label: 'Editar', onSelect: () => openFromMenu('edit') },
                    {
                        label: investment.archived ? 'Restaurar' : 'Arquivar',
                        onSelect: () => openFromMenu('archive'),
                    },
                ]}
            />
            {dialogs}
        </div>
    );
}

/** The detail page's actions: update the balance, register a movement, and a menu with edit and archive. */
export function InvestmentHeaderActions({ investment }: { investment: InvestmentSummary }) {
    const wrapper = useRef<HTMLDivElement>(null);
    const { dialogs, open } = useInvestmentDialogs(investment);
    const openFromMenu = (dialog: Parameters<typeof open>[0]) =>
        open(dialog, wrapper.current?.querySelector<HTMLElement>('[aria-label^="Mais ações"]') ?? null);

    return (
        <div ref={wrapper} className={styles.header}>
            <Button type="button" variant="secondary" onClick={() => open('cashflow')}>
                Registrar movimentação
            </Button>
            <Button type="button" onClick={() => open('snapshot')}>
                Atualizar saldo
            </Button>
            <RowActions
                label={`Mais ações de ${investment.name}`}
                items={[
                    { label: 'Editar', onSelect: () => openFromMenu('edit') },
                    {
                        label: investment.archived ? 'Restaurar' : 'Arquivar',
                        onSelect: () => openFromMenu('archive'),
                    },
                ]}
            />
            {dialogs}
        </div>
    );
}

/** "Corrigir" and "Excluir" in the "…" menu of a balance row on the detail page. */
export function SnapshotRowActions({
    investment,
    snapshot,
}: {
    investment: { id: string; name: string };
    snapshot: { id: string; amountInCents: string; recordedAt: string };
}) {
    const router = useRouter();
    const wrapper = useRef<HTMLDivElement>(null);
    const returnFocusRef = useRef<HTMLElement | null>(null);
    const updateSnapshots = useUpdateLiveItems(LIVE_LISTS.investmentSnapshots(investment.id));
    const confirmation = useFormConfirmation();
    const [editing, setEditing] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [error, setError] = useState('');
    const endpoint = `/api/investments/${encodeURIComponent(investment.id)}/snapshots/${encodeURIComponent(snapshot.id)}`;

    async function remove() {
        if (deleting || !window.confirm('Excluir este saldo? Os indicadores são recalculados sem ele.')) return;
        setDeleting(true);
        setError('');
        try {
            const response = await fetch(endpoint, { method: 'DELETE' });
            if (!response.ok) throw new Error();
            updateSnapshots({ remove: [snapshot.id] });
            refreshServerData(router);
        } catch {
            setError('Não foi possível excluir o saldo.');
        } finally {
            setDeleting(false);
        }
    }

    return (
        <div ref={wrapper} className={styles.row}>
            <RowActions
                label={`Ações do saldo de ${snapshot.recordedAt.split('-').reverse().join('/')}`}
                items={[
                    {
                        label: 'Corrigir',
                        onSelect: () => {
                            returnFocusRef.current = wrapper.current?.querySelector('button') ?? null;
                            confirmation.clear();
                            setEditing(true);
                        },
                    },
                    { label: 'Excluir', onSelect: remove, disabled: deleting },
                ]}
            />
            {editing && (
                <SnapshotDialog
                    investment={investment}
                    snapshot={snapshot}
                    onClose={() => setEditing(false)}
                    onSaved={confirmation.confirm}
                    returnFocusTo={returnFocusRef}
                />
            )}
            <span className={kit.feedback} role="alert">
                {error}
            </span>
            <FormFeedback message={confirmation.message} />
        </div>
    );
}

/** The page header's "Novo investimento" button and its dialog. */
export function NewInvestmentButton({ institutions }: { institutions: string[] }) {
    const [open, setOpen] = useState(false);
    const confirmation = useFormConfirmation();
    return (
        <>
            <Button
                type="button"
                onClick={() => {
                    confirmation.clear();
                    setOpen(true);
                }}
            >
                Novo investimento
            </Button>
            {open && (
                <InvestmentDialog
                    institutions={institutions}
                    onClose={() => setOpen(false)}
                    onSaved={confirmation.confirm}
                />
            )}
            <FormFeedback message={confirmation.message} />
        </>
    );
}

/** A button that opens one investment dialog, e.g. in an empty list ("Registrar movimentação"). */
export function InvestmentDialogButton({
    investment,
    dialog,
    children,
}: {
    investment: InvestmentSummary;
    dialog: 'snapshot' | 'cashflow';
    children: string;
}) {
    const { dialogs, open } = useInvestmentDialogs(investment);
    return (
        <>
            <Button type="button" variant="secondary" size="sm" onClick={() => open(dialog)}>
                {children}
            </Button>
            {dialogs}
        </>
    );
}
