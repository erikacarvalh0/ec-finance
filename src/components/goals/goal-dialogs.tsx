'use client';

import { useState } from 'react';
import { Input } from '@erikacarvalho/react/Input';
import { Select } from '@/components/ecds-v1/compat';
import { Button } from '@/components/ecds-v1/compat';
import { DatePicker } from '@/components/DatePicker';
import { FormFeedback } from '@/components/FormFeedback';
import { MoneyInput } from '@/components/form-kit/money-input';
import { FormDialog, fieldText, type FormValues } from '@/components/form-kit/form-dialog';
import kit from '@/components/form-kit/fields.module.css';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { addGoalMovementAction, createGoalAction } from '@/app/(app)/goals/actions';
import { goalItem, type GoalRow } from '@/app/(app)/goals/rows';
import { goalMovementItem } from '@/app/(app)/goals/movement-item';
import { parseReaisToCents } from '@/lib/money';

function validateName(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    if (value.trim().length > 100) return 'Use até 100 caracteres.';
}

function validatePositive(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    const cents = parseReaisToCents(value);
    if (cents === null || cents <= BigInt(0)) return 'Informe um valor maior que zero.';
}

function validateOptional(value: string) {
    if (value.trim() && parseReaisToCents(value) === null) return 'Informe um valor válido.';
}

const cents = (values: FormValues, key: string) => parseReaisToCents(fieldText(values, key)) ?? BigInt(0);

/** "Nova meta": name, target, what is already saved and an optional deadline. */
export function GoalDialog({ onClose, onSaved }: { onClose: () => void; onSaved?: (message: string) => void }) {
    const push = usePushLiveItems<GoalRow>(LIVE_LISTS.goals);

    async function submit(values: FormValues) {
        const deadline = fieldText(values, 'deadline');
        const result = await createGoalAction({
            name: fieldText(values, 'name'),
            targetInCents: cents(values, 'target').toString(),
            savedInCents: cents(values, 'saved').toString(),
            ...(deadline ? { deadline } : {}),
        });
        if (!result.ok) throw new Error('Não foi possível cadastrar a meta.');
        // The action revalidates the page (indicators) and returns the goal, shown right away.
        push(result.data.map((goal) => goalItem(goal, [])));
        onSaved?.('Meta cadastrada.');
    }

    return (
        <FormDialog
            title="Nova meta"
            intro="Defina quanto quer juntar e, se quiser, até quando. Os valores são informados por você e não são saldos bancários."
            submitLabel="Criar meta"
            onClose={onClose}
            onSubmit={submit}
        >
            <Input name="name" label="Nome da meta" isRequired validate={validateName} customClass={kit.wide} />
            <MoneyInput name="target" label="Valor-alvo" validate={validatePositive} />
            <MoneyInput name="saved" label="Valor já reservado" isRequired={false} validate={validateOptional} />
            <DatePicker name="deadline" label="Prazo (opcional)" type="date" />
        </FormDialog>
    );
}

/** "Registrar movimentação": a deposit into or a withdrawal from a goal. */
export function GoalMovementDialog({
    goal,
    onClose,
    onSaved,
}: {
    goal: { id: string; name: string };
    onClose: () => void;
    onSaved?: (message: string) => void;
}) {
    const push = usePushLiveItems<LiveRow>(LIVE_LISTS.goalMovements(goal.id));

    async function submit(values: FormValues) {
        const result = await addGoalMovementAction(goal.id, {
            type: fieldText(values, 'type') || 'DEPOSIT',
            amountInCents: cents(values, 'amount').toString(),
        });
        if (!result.ok) throw new Error('Não foi possível registrar a movimentação.');
        // The action revalidates the page (the goal's totals) and returns the movement, shown right away.
        push(result.data.map(goalMovementItem));
        onSaved?.('Movimentação registrada.');
    }

    return (
        <FormDialog
            title="Registrar movimentação"
            intro={`Registre um aporte ou uma retirada em ${goal.name}.`}
            submitLabel="Registrar"
            onClose={onClose}
            onSubmit={submit}
        >
            <Select
                name="type"
                label="Movimentação"
                options={[
                    { value: 'DEPOSIT', label: 'Aporte' },
                    { value: 'WITHDRAWAL', label: 'Retirada' },
                ]}
                defaultValue="DEPOSIT"
                required
            />
            <MoneyInput name="amount" label="Valor" validate={validatePositive} />
        </FormDialog>
    );
}

/** A button that opens one of the goal dialogs, with the confirmation shown after it closes. */
export function GoalDialogButton({
    dialog,
    goal,
    variant = 'primary',
    children,
}: {
    dialog: 'goal' | 'movement';
    goal?: { id: string; name: string };
    variant?: 'primary' | 'secondary';
    children: string;
}) {
    const [open, setOpen] = useState(false);
    const [message, setMessage] = useState('');
    const close = () => setOpen(false);
    return (
        <>
            <Button
                type="button"
                variant={variant}
                size={variant === 'secondary' ? 'sm' : undefined}
                onClick={() => {
                    setMessage('');
                    setOpen(true);
                }}
            >
                {children}
            </Button>
            {open && dialog === 'goal' && <GoalDialog onClose={close} onSaved={setMessage} />}
            {open && dialog === 'movement' && goal && (
                <GoalMovementDialog goal={goal} onClose={close} onSaved={setMessage} />
            )}
            <FormFeedback message={message} />
        </>
    );
}
