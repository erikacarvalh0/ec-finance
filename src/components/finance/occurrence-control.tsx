'use client';

import { useState } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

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
    const [status, setStatus] = useState<Status | ''>(initialStatus);
    const [amount, setAmount] = useState('');
    const submit = useSubmitAction();

    function save() {
        return submit.run(async () => {
            const actualAmountInCents = status === 'SETTLED'
                ? optionalCents(amount)
                : undefined;

            await sendJson(`/api/forecast/${kind}/${encodeURIComponent(sourceId)}`, {
                method: 'PATCH',
                body: {
                    month,
                    status,
                    ...(actualAmountInCents !== undefined
                        ? { actualAmountInCents }
                        : {}),
                },
                errorMessage: 'Não foi possível atualizar este lançamento.',
                preferApiError: false,
            });
            return 'Atualizado.';
        });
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
            <Button type="button" size="sm" disabled={submit.pending || !status} onClick={save}>
                Salvar
            </Button>
            <span role="status">{submit.message}</span>
        </div>
    );
}
