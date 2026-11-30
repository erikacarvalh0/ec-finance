'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { reaisInputToCents } from '@/lib/money';

export function InvestmentCashflowForm({
    investmentId,
}: { investmentId: string }) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [feedback, setFeedback] = useState('');

    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const values = new FormData(form);
        setFeedback('');
        setBusy(true);

        try {
            const response = await fetch(
                `/api/investments/${encodeURIComponent(investmentId)}/cashflows`,
                {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        type: String(values.get('type')),
                        amountInCents: reaisInputToCents(String(values.get('amount')), {
                            invalid: 'Informe um valor válido.',
                            notPositive: 'Informe um valor maior que zero.',
                        }),
                        occurredAt: String(values.get('occurredAt')),
                    }),
                },
            );

            if (!response.ok) {
                const data = await response.json().catch(() => ({}));
                throw new Error(data.error ?? 'Não foi possível registrar o movimento.');
            }
            setFeedback('Movimento registrado.');
            form.reset();
            router.refresh();
        } catch (error) {
            setFeedback(error instanceof Error ? error.message : 'Erro ao registrar.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <form className="finance-form" onSubmit={submit}>
            <Select
                name="type"
                label="Movimento"
                options={[
                    { value: 'DEPOSIT', label: 'Aporte' },
                    { value: 'WITHDRAWAL', label: 'Resgate' },
                ]}
                defaultValue="DEPOSIT"
                required
            />
            <label>
                Valor (R$)
                <Input name="amount" inputMode="decimal" placeholder="100,00" required />
            </label>
            <label>
                Data do movimento
                <Input
                    name="occurredAt"
                    type="date"
                    defaultValue={new Date().toISOString().slice(0, 10)}
                    required
                />
            </label>
            <Button type="submit" disabled={busy}>Registrar movimento</Button>
            <span role="status">{feedback}</span>
        </form>
    );
}
