'use client';
import { FormFeedback } from '@/components/FormFeedback';

import { useRef, useState, type FormEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { Button, Input } from '@/components/ecds-v1/compat';
import { createIncomeAction } from '@/app/(app)/incomes/actions';
import { unwrapActionResult } from '@/lib/action-result';
import { usePushLiveItems, withPendingActions, type LiveRow } from '@/components/live-list';
import { addInvestmentSnapshotAction } from '@/app/(app)/investments/[id]/actions';
import { snapshotItem } from '@/app/(app)/investments/[id]/rows';
import { LIVE_LISTS } from '@/components/live-list/keys';
import type { IncomeHistoryRow } from '@/components/IncomeHistory';
import { toCents, submitJson, useFeedback } from './form-utils';
import styles from './income-form.module.css';
export { ExpenseForm } from '@/components/ExpenseForm';

export function IncomeForm({
    categories = [],
    onSuccess,
    onDirty,
}: {
    categories?: Array<{ id: string; name: string }>;
    onSuccess?: () => void;
    onDirty?: () => void;
}) {
    const feedback = useFeedback('Entrada registrada com sucesso.');
    const searchParams = useSearchParams();
    const pushIncomeRows = usePushLiveItems<IncomeHistoryRow>(LIVE_LISTS.incomes);
    const [type, setType] = useState('');
    const [amount, setAmount] = useState('');
    const [errors, setErrors] = useState<Record<string, string>>({});
    const submitting = useRef(false);

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        if (submitting.current) return;
        const data = new FormData(event.currentTarget);
        const description = String(data.get('description') ?? '').trim();
        const date = String(data.get('date') ?? '');
        const categoryId = String(data.get('categoryId') ?? '');
        const nextErrors: Record<string, string> = {};
        let amountInCents = '0';
        if (!description) nextErrors.description = 'Informe uma descrição.';
        try {
            amountInCents = toCents(String(data.get('amount') ?? '').replace(/\.(?=\d{3}(?:[.,]|$))/g, ''));
            if (BigInt(amountInCents) <= BigInt(0) || amountInCents.length > 18) throw new Error();
        } catch {
            nextErrors.amount = 'Informe um valor maior que zero.';
        }
        if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) nextErrors.date = 'Informe uma data válida.';
        if (type !== 'SALARY' && !categoryId) nextErrors.categoryId = 'Selecione uma categoria.';
        if (!type) nextErrors.type = 'Selecione o tipo de entrada.';
        setErrors(nextErrors);
        if (Object.keys(nextErrors).length) {
            event.currentTarget.querySelector<HTMLElement>(`#income-${Object.keys(nextErrors)[0]}`)?.focus();
            return;
        }
        submitting.current = true;
        try {
            await feedback.save(
                async () => {
                    // Shown in the history right away from the action's rows (see live-list).
                    pushIncomeRows(
                        withPendingActions<IncomeHistoryRow>(
                            unwrapActionResult(
                                await createIncomeAction(
                                    {
                                        type,
                                        ...(type !== 'SALARY' ? { categoryId } : {}),
                                        amountInCents,
                                        description,
                                        date,
                                    },
                                    searchParams?.toString() ?? '',
                                ),
                                'Não foi possível salvar a entrada.',
                            ),
                        ),
                    );
                    onSuccess?.();
                },
                { refresh: 'action' },
            );
        } finally {
            submitting.current = false;
        }
    }

    function error(name: string) {
        return (
            <small id={`income-error-${name}`} className={styles['income-form__error']}>
                {errors[name]}
            </small>
        );
    }

    function attributes(name: string) {
        const labels: Record<string, string> = {
            description: 'Descrição',
            amount: 'Valor (R$)',
            date: 'Data da entrada',
            categoryId: 'Categoria',
            type: 'Tipo',
        };
        return {
            id: `income-${name}`,
            'aria-label': labels[name],
            required: true,
            'aria-invalid': Boolean(errors[name]),
            'aria-describedby': `income-error-${name}`,
        };
    }

    return (
        <form
            noValidate
            onSubmit={onSubmit}
            onChange={() => {
                feedback.clear();
                onDirty?.();
            }}
            className={styles['income-form']}
        >
            <p id="income-dialog-description" className={styles['income-form__intro'] + ' finance-dialog__subtitle'}>
                Registre uma nova receita no seu controle financeiro.
            </p>
            <label className={styles['income-form__wide']}>
                <span id="income-label-description">
                    Descrição <b aria-hidden="true">*</b>
                </span>
                <input
                    name="description"
                    autoFocus
                    maxLength={255}
                    placeholder="Ex.: Salário, Freelance, Reembolso"
                    {...attributes('description')}
                />
                {error('description')}
            </label>
            <label>
                <span id="income-label-amount">
                    Valor (R$) <b aria-hidden="true">*</b>
                </span>
                <input
                    name="amount"
                    inputMode="numeric"
                    placeholder="0,00"
                    value={amount}
                    onChange={(event) => {
                        const digits = event.target.value.replace(/\D/g, '').slice(0, 15);
                        setAmount(
                            digits
                                ? (Number(digits) / 100).toLocaleString('pt-BR', {
                                      minimumFractionDigits: 2,
                                      maximumFractionDigits: 2,
                                  })
                                : '',
                        );
                    }}
                    {...attributes('amount')}
                />
                {error('amount')}
            </label>
            <label>
                <span id="income-label-date">
                    Data da entrada <b aria-hidden="true">*</b>
                </span>
                <Input name="date" type="date" {...attributes('date')} />
                {error('date')}
            </label>
            {type !== 'SALARY' && (
                <label className={styles['income-form__wide']}>
                    <span id="income-label-categoryId">
                        Categoria <b aria-hidden="true">*</b>
                    </span>
                    <select name="categoryId" defaultValue="" {...attributes('categoryId')}>
                        <option value="" disabled>
                            Selecione
                        </option>
                        {categories.map((category) => (
                            <option key={category.id} value={category.id}>
                                {category.name}
                            </option>
                        ))}
                    </select>
                    {error('categoryId')}
                </label>
            )}
            <label className={styles['income-form__wide']}>
                <span id="income-label-type">
                    Tipo <b aria-hidden="true">*</b>
                </span>
                <select
                    name="type"
                    value={type}
                    onChange={(event) => setType(event.target.value)}
                    {...attributes('type')}
                >
                    <option value="" disabled>
                        Selecione
                    </option>
                    <option value="SALARY">Salário</option>
                    <option value="RECURRING">Recorrente</option>
                    <option value="OTHER">Eventual</option>
                </select>
                {error('type')}
                {type && (
                    <small className={styles['income-form__hint']}>
                        {type !== 'OTHER' ? 'Se repete todos os meses.' : 'Acontece uma única vez.'}
                    </small>
                )}
            </label>
            <div className={styles['income-form__actions']}>
                <Button type="submit" disabled={feedback.saving}>
                    {feedback.saving ? 'Salvando…' : 'Salvar entrada'}
                </Button>
            </div>
            <p className={styles['income-form__feedback']} role="status">
                {feedback.error}
            </p>
            <FormFeedback message={feedback.success} />
        </form>
    );
}

export function InvestmentForm({ investmentId }: { investmentId?: string }) {
    const feedback = useFeedback(
        investmentId ? 'Saldo do investimento atualizado com sucesso.' : 'Investimento cadastrado com sucesso.',
    );
    const pushSnapshots = usePushLiveItems<LiveRow>(LIVE_LISTS.investmentSnapshots(investmentId ?? ''));

    async function onSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const form = event.currentTarget;
        const data = new FormData(form);

        await feedback.save(
            async () => {
                if (investmentId) {
                    // The action revalidates the page and returns the new valuation, shown right away.
                    pushSnapshots(
                        unwrapActionResult(
                            await addInvestmentSnapshotAction(investmentId, {
                                amountInCents: toCents(String(data.get('amount'))),
                                recordedAt: String(data.get('date')),
                            }),
                            'Não foi possível atualizar o saldo.',
                        ).map((snapshot) => snapshotItem(investmentId, snapshot)),
                    );
                } else {
                    await submitJson('/api/investments', {
                        name: String(data.get('name')),
                    });
                }

                form.reset();
            },
            { refresh: investmentId ? 'action' : true },
        );
    }

    return (
        <form onChange={feedback.clear} onSubmit={onSubmit} className="finance-form">
            {investmentId ? (
                <>
                    <label>
                        Valor atualizado (R$)
                        <Input name="amount" inputMode="decimal" required />
                    </label>
                    <label>
                        Data da atualização
                        <Input name="date" type="date" required />
                    </label>
                </>
            ) : (
                <label>
                    Nome do investimento
                    <Input name="name" placeholder="Caixinha" required />
                </label>
            )}
            <Button type="submit" disabled={feedback.saving}>
                {investmentId ? 'Registrar saldo atualizado' : 'Criar investimento'}
            </Button>
            <p role="status">{feedback.error}</p>
            <FormFeedback message={feedback.success} />
        </form>
    );
}

/**
 * Marks an imported card transaction as a fixed expense. Future imports from
 * the same merchant on this card are marked too (see fixed-expenses-service).
 */
export function MarkFixedButton({ transactionId, description }: { transactionId: string; description: string }) {
    const feedback = useFeedback('Marcada como fixa.');

    return (
        <div>
            <Button
                size="sm"
                variant="secondary"
                disabled={feedback.saving}
                aria-label={`Marcar ${description} como despesa fixa`}
                onClick={() =>
                    feedback.save(() => submitJson(`/api/transactions/${encodeURIComponent(transactionId)}/fixed`, {}))
                }
            >
                Marcar como fixa
            </Button>
            <span role="status">{feedback.message}</span>
        </div>
    );
}
