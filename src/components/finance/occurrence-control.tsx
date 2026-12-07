'use client';

import { useState } from 'react';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { useSubmitAction } from '@/components/shared/use-submit-action';
import { reaisInputToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

import {
    OCCURRENCE_STATUSES,
    occurrenceStatusLabel,
    type OccurrenceKind as Kind,
    type OccurrenceStatus as Status,
} from './occurrence-status';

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
    description,
    onDirty,
}: {
    kind: Kind;
    sourceId: string;
    month: string;
    initialStatus: Status;
    description?: string;
    onDirty?: (dirty: boolean) => void;
}) {
    const [status, setStatus] = useState<Status | ''>(initialStatus);
    const [amount, setAmount] = useState('');
    const submit = useSubmitAction();

    function save() {
        return submit.run(async () => {
            const actualAmountInCents = status === 'SETTLED' ? optionalCents(amount) : undefined;

            await sendJson(`/api/forecast/${kind}/${encodeURIComponent(sourceId)}`, {
                method: 'PATCH',
                body: {
                    month,
                    status,
                    ...(actualAmountInCents !== undefined ? { actualAmountInCents } : {}),
                },
                errorMessage: 'Não foi possível atualizar este lançamento.',
                preferApiError: false,
            });
            onDirty?.(false);
            return 'Atualizado.';
        });
    }

    return (
        <div className="occurrence-control">
            <Select
                name="status"
                aria-label="Status do lançamento"
                options={OCCURRENCE_STATUSES.map((value) => ({ value, label: occurrenceStatusLabel(kind, value) }))}
                value={status}
                onValueChange={(value) => {
                    setStatus(value as Status | '');
                    onDirty?.(true);
                }}
                disabled={submit.pending}
                required
            />
            {status === 'SETTLED' ? (
                <Input
                    aria-label="Valor realizado em reais (opcional)"
                    inputMode="decimal"
                    placeholder="Valor real (opcional)"
                    value={amount}
                    disabled={submit.pending}
                    onChange={(event) => {
                        setAmount(event.target.value);
                        onDirty?.(true);
                    }}
                />
            ) : (
                <span>Disponível após a realização</span>
            )}
            <Button
                type="button"
                size="sm"
                disabled={submit.pending || !status}
                aria-label={description ? `Salvar ${description} — ${month}` : undefined}
                onClick={save}
            >
                {submit.pending ? 'Salvando…' : 'Salvar'}
            </Button>
            <span role="status">{submit.error || submit.success}</span>
        </div>
    );
}
