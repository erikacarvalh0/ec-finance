'use client';
import { useRef, useState, useEffect, useId } from 'react';
import { ExpenseActions } from '@/components/ExpenseActions';
import { useRouter } from 'next/navigation';
import { RecordEditForm } from '@/components/finance/record-edit-form';
import { EndRecurrenceForm } from '@/components/finance/end-recurrence-form';
import { Button } from '@/components/ecds-v1/compat';
import styles from './index.module.css';

type Record = Extract<Parameters<typeof RecordEditForm>[0]['record'], { kind: 'income' }>;
type Action = 'edit' | 'archive' | 'end';
export function IncomeActions({ record, categories, archived }: { record: Record; categories: Array<{id: string; name: string}>; archived: boolean }) {
    const router = useRouter();
    const dialog = useRef<HTMLDialogElement>(null);
    const trigger = useRef<HTMLButtonElement | null>(null);
    const [action, setAction] = useState<Action | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const titleId = useId();
    useEffect(() => { if (action && !dialog.current?.open) dialog.current?.showModal(); }, [action]);
    function close() {
        dialog.current?.close();
        setAction(null);
        setError('');
        trigger.current?.focus();
    }
    async function archive() {
        if (saving) return;
        setSaving(true);
        setError('');
        try {
            const response = await fetch('/api/incomes/' + encodeURIComponent(record.id) + '/archive', { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ archived: !archived }) });
            if (!response.ok) throw new Error('Não foi possível atualizar a entrada.');
            close();
            router.refresh();
        } catch (e) { setError(e instanceof Error ? e.message : 'Falha ao atualizar.'); }
        finally { setSaving(false); }
    }
    return <div className={styles.actions}>
        <div onClick={event => { const button = event.currentTarget.querySelector('button'); if (button) trigger.current = button; }}>
            <ExpenseActions description={record.description || 'entrada'} archived={archived} paid={false} installments={1} handlers={{ ...(!archived ? { edit: () => setAction('edit'), archive: () => setAction('archive'), ...(record.type === 'RECURRING' ? { end: () => setAction('end') } : {}) } : { restore: () => setAction('archive') }) }} entity="income" />
        </div>
        {action && <dialog ref={dialog} aria-labelledby={titleId} className={styles.dialog} onCancel={event => { event.preventDefault(); if (!saving) close(); }}>
            <header><h2 id={titleId}>{action === 'edit' ? 'Editar entrada' : action === 'end' ? 'Encerrar recorrência' : archived ? 'Restaurar entrada?' : 'Arquivar entrada?'}</h2><Button variant="ghost" type="button" aria-label="Fechar" disabled={saving} onClick={close}>×</Button></header>
            {action === 'edit' && <RecordEditForm inline record={record} categories={categories} onSuccess={close}/>}
            {action === 'end' && <EndRecurrenceForm kind="income" id={record.id} currentDate={record.endsOn}/>}
            {action === 'archive' && <><p>{record.description || 'Entrada'} — {archived ? 'voltará ao histórico ativo.' : 'será movida para as entradas arquivadas.'}</p><p role="alert">{error}</p><footer><Button variant="secondary" type="button" disabled={saving} onClick={close}>Cancelar</Button><Button type="button" disabled={saving} onClick={archive}>{saving ? 'Salvando…' : 'Confirmar'}</Button></footer></>}
        </dialog>}
    </div>;
}
