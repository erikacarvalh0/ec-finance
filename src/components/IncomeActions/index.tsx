'use client';
import { useRef, useState } from 'react';
import { Dialog } from '@erikacarvalho/react/Dialog';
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
    const trigger = useRef<HTMLButtonElement | null>(null);
    const [action, setAction] = useState<Action | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    function close() {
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
        {action && <Dialog isOpen toggleDialog={() => { if (!saving) close(); }} title={action === 'edit' ? 'Editar entrada' : action === 'end' ? 'Encerrar recorrência' : archived ? 'Restaurar entrada?' : `Deseja arquivar ${record.description || 'entrada'}?`} icon={<span className={styles.icon} aria-hidden="true"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="M8 12h8"/></svg></span>}>
            {action === 'edit' && <RecordEditForm inline record={record} categories={categories} onSuccess={close}/>}
            {action === 'end' && <EndRecurrenceForm kind="income" id={record.id} currentDate={record.endsOn}/>}
            {action === 'archive' && <><p className="finance-dialog__subtitle">{archived ? 'A entrada voltará ao histórico ativo.' : 'Você poderá consultar essa entrada na seção "Entradas Arquivadas" e poderá alterar posteriormente.'}</p><p role="alert">{error}</p><footer className={styles.footer}><Button type="button" disabled={saving} onClick={archive}>{saving ? 'Salvando…' : 'Confirmar'}</Button></footer></>}
        </Dialog>}
    </div>;
}
