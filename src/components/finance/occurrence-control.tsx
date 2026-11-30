'use client';

import { useRouter } from 'next/navigation';
import { useState, useRef } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';

type Status = 'PENDING' | 'SETTLED' | 'CANCELED';

function toCents(value: string): string | undefined {
    if (!value.trim()) {
        return undefined;
    }

    const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(value.trim());

    if (!match) {
        throw new Error('Informe um valor válido com até duas casas decimais.');
    }

    return (
        BigInt(match[1]) * BigInt(100)
        + BigInt((match[2] ?? '').padEnd(2, '0') || '0')
    ).toString();
}

export function OccurrenceControl({
    kind,
    sourceId,
    month,
    initialStatus,
    description,
    onDirty,
}: {
    kind: 'expense' | 'income';
    sourceId: string;
    month: string;
    initialStatus: Status;
    description?: string;
    onDirty?: (dirty: boolean) => void;
}) {
    const router = useRouter();
    const [status, setStatus] = useState<Status>(initialStatus);
    const [amount, setAmount] = useState('');
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    const submitting = useRef(false);
    async function submit() {
        if (submitting.current) return;
        submitting.current = true;
        setSaving(true);
        setMessage('');

        try {
            const actualAmountInCents = status === 'SETTLED'
                ? toCents(amount)
                : undefined;

            const response = await fetch(
                `/api/forecast/${kind}/${encodeURIComponent(sourceId)}`,
                {
                    method: 'PATCH',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        month,
                        status,
                        ...(actualAmountInCents !== undefined
                            ? { actualAmountInCents }
                            : {}),
                    }),
                },
            );

            if (!response.ok) {
                throw new Error('Não foi possível atualizar este lançamento.');
            }

            setMessage('Atualizado.');
            onDirty?.(false);
            router.refresh();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            submitting.current = false;
            setSaving(false);
        }
    }

    return (
        <div className="occurrence-control">
            <Select
                aria-label="Status do lançamento"
                value={status}
                disabled={saving}
                onChange={(event) => { setStatus(event.target.value as Status); onDirty?.(true); }}
            >
                <option value="PENDING">Pendente</option>
                <option value="SETTLED">{kind === 'expense' ? 'Pago' : 'Recebido'}</option>
                <option value="CANCELED">Cancelado</option>
            </Select>
            {status === 'SETTLED' ? (
                <Input
                    aria-label="Valor realizado em reais (opcional)"
                    inputMode="decimal"
                    placeholder="Valor real (opcional)"
                    value={amount}
                    disabled={saving}
                    onChange={(event) => { setAmount(event.target.value); onDirty?.(true); }}
                />
            ) : <span>Disponível após a realização</span>}
            <Button type="button" size="sm" disabled={saving} aria-label={description ? 'Salvar ' + description + ' — ' + month : undefined} onClick={submit}>
                {saving ? 'Salvando…' : 'Salvar'}
            </Button>
            <span role="status">{message}</span>
        </div>
    );
}
