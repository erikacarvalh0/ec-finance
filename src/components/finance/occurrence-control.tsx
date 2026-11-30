'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { reaisInputToCents } from '@/lib/money';

type Status = 'PENDING' | 'SETTLED' | 'CANCELED';

/** The actual amount is optional: an empty field keeps the forecast amount. */
function optionalCents(value: string): string | undefined {
    return value.trim()
        ? reaisInputToCents(value, { invalid: 'Informe um valor válido com até duas casas decimais.' })
        : undefined;
}

export function OccurrenceControl({
    kind,
    sourceId,
    month,
    initialStatus,
}: {
    kind: 'expense' | 'income';
    sourceId: string;
    month: string;
    initialStatus: Status;
}) {
    const router = useRouter();
    const [status, setStatus] = useState<Status | ''>(initialStatus);
    const [amount, setAmount] = useState('');
    const [message, setMessage] = useState('');
    const [saving, setSaving] = useState(false);

    async function submit() {
        setSaving(true);
        setMessage('');

        try {
            const actualAmountInCents = status === 'SETTLED'
                ? optionalCents(amount)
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
            router.refresh();
        } catch (error) {
            setMessage(error instanceof Error ? error.message : 'Erro inesperado.');
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="occurrence-control">
            <Select
                name="status"
                aria-label="Status do lançamento"
                options={[
                    { value: 'PENDING', label: 'Pendente' },
                    { value: 'SETTLED', label: kind === 'expense' ? 'Pago' : 'Recebido' },
                    { value: 'CANCELED', label: 'Cancelado' },
                ]}
                value={status}
                onValueChange={(value) => setStatus(value as Status | '')}
                required
            />
            {status === 'SETTLED' && (
                <Input
                    aria-label="Valor realizado em reais (opcional)"
                    inputMode="decimal"
                    placeholder="Valor real (opcional)"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                />
            )}
            <Button type="button" size="sm" disabled={saving || !status} onClick={submit}>
                Salvar
            </Button>
            <span role="status">{message}</span>
        </div>
    );
}
