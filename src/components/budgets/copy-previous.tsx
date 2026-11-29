'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ecds-v1/compat';

export function CopyPreviousMonthBudgets({ targetPeriod, categoryCount }: { targetPeriod: string; categoryCount?: number }) {
    const router = useRouter();
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState('');

    async function copy() {
        setSaving(true);
        setMessage('');
        try {
            const response = await fetch('/api/budgets/copy-previous', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ targetPeriod }),
            });
            if (!response.ok) throw new Error('Não foi possível copiar os orçamentos.');
            const result: { copied: number; found: number } = await response.json();
            setMessage(`${result.copied} orçamento(s) copiado(s). ${Math.max(0,result.found-result.copied)} ignorado(s). ${categoryCount===undefined?'':Math.max(0,categoryCount-result.found)+' sem origem disponível.'} Limites já configurados foram preservados.`);
            router.refresh();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Erro ao copiar orçamentos.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div>
            <Button type="button" onClick={copy} disabled={saving}>
                Copiar mês anterior
            </Button>
            <p role="status">{message}</p>
        </div>
    );
}
