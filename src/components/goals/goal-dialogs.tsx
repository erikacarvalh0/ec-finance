'use client';

import { useId, useState } from 'react';
import { Input } from '@erikacarvalho/design-system/Input';
import { Select } from '@/components/ecds-v1/compat';
import { Button } from '@/components/ecds-v1/compat';
import { DatePicker } from '@/components/DatePicker';
import { FormFeedback } from '@/components/FormFeedback';
import { DataTable } from '@/components/data-table';
import { SettingsSwitch } from '@/components/SettingsSwitch';
import { InvestmentDialog } from '@/components/investments/investment-dialogs';
import { MoneyInput } from '@/components/form-kit/money-input';
import { FormDialog, fieldText, type FormValues } from '@/components/form-kit/form-dialog';
import kit from '@/components/form-kit/fields.module.css';
import { usePushLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { addGoalMovementAction, createGoalAction, setGoalInvestmentsAction } from '@/app/(app)/goals/actions';
import { goalItem, type GoalInvestmentOption, type GoalRow } from '@/app/(app)/goals/rows';
import { expectServerRender } from '@/components/server-render/watchdog';
import { formatCurrency } from '@/lib/money';
import styles from './goals-table.module.css';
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

/**
 * "Nova meta": name, target, an optional deadline, and what is already saved:
 * typed in or, with "Ligar investimentos" on, taken from the balances of the
 * investments checked in the table. Without any investment, one can be
 * registered on top, keeping what was typed.
 */
export function GoalDialog({
    investments,
    onClose,
    onSaved,
}: {
    investments: readonly GoalInvestmentOption[];
    onClose: () => void;
    onSaved?: (message: string) => void;
}) {
    const push = usePushLiveItems<GoalRow>(LIVE_LISTS.goals);
    const [created, setCreated] = useState<GoalInvestmentOption[]>([]);
    const [linking, setLinking] = useState(false);
    const [selected, setSelected] = useState<string[]>([]);
    const [registering, setRegistering] = useState(false);
    // The page may refresh with the one just created.
    const options = [...investments, ...created.filter((item) => !investments.some(({ id }) => id === item.id))];

    async function submit(values: FormValues) {
        if (linking && !selected.length) throw new Error('Marque ao menos um investimento.');
        const linked = linking ? selected : [];
        const deadline = fieldText(values, 'deadline');
        const result = await createGoalAction(
            {
                name: fieldText(values, 'goalName'),
                targetInCents: cents(values, 'target').toString(),
                savedInCents: linking ? '0' : cents(values, 'saved').toString(),
                ...(deadline ? { deadline } : {}),
            },
            linked,
        );
        if (!result.ok) throw new Error('Não foi possível cadastrar a meta.');
        // The action revalidates the page (indicators) and returns the goal, shown right away.
        push(result.data.map((goal) => goalItem(goal, [], goal.funding)));
        // Other goals sharing these investments change too: the page reloads every goal.
        if (linked.length) expectServerRender();
        onSaved?.('Meta cadastrada.');
    }

    return (
        <>
            <FormDialog
                title="Nova meta"
                intro="Defina quanto quer juntar e, se quiser, até quando."
                submitLabel="Criar meta"
                onClose={onClose}
                onSubmit={submit}
            >
                {/* Not "name": the ECDS Input builds its id from it, and "Novo investimento", open on top, has a "name" too. */}
                <Input name="goalName" label="Nome da meta" isRequired validate={validateName} customClass={kit.wide} />
                <MoneyInput name="target" label="Valor-alvo" validate={validatePositive} />
                <DatePicker name="deadline" label="Prazo" type="date" />
                <div className={styles.linking}>
                    <SettingsSwitch label="Ligar investimentos" checked={linking} onChange={setLinking} />
                </div>
                {!linking ? (
                    <MoneyInput
                        name="saved"
                        label="Valor já reservado"
                        isRequired={false}
                        validate={validateOptional}
                    />
                ) : options.length ? (
                    <div className={styles.linked}>
                        <InvestmentChoices options={options} selected={selected} onChange={setSelected} />
                        <p className={[kit.hint, styles.fitText].join(' ')}>
                            O valor reservado segue o saldo dos marcados. Um investimento em mais de uma meta é dividido
                            igualmente entre elas.
                        </p>
                    </div>
                ) : (
                    <div className={styles.noInvestments}>
                        <p className={[kit.hint, styles.fitText].join(' ')}>
                            Você ainda não tem investimentos. Cadastre um para ligá-lo à meta.
                        </p>
                        <Button type="button" variant="secondary" size="sm" onClick={() => setRegistering(true)}>
                            Cadastrar investimento
                        </Button>
                    </div>
                )}
            </FormDialog>
            {registering && (
                <InvestmentDialog
                    onClose={() => setRegistering(false)}
                    onCreated={(investment) => {
                        setCreated((current) => [...current, investment]);
                        setSelected((current) => [...current, investment.id]);
                    }}
                />
            )}
        </>
    );
}

/** The investments a goal can use, with their balances and a checkbox to link each one. */
function InvestmentChoices({
    options,
    selected,
    onChange,
}: {
    options: readonly GoalInvestmentOption[];
    selected: readonly string[];
    onChange: (selected: string[]) => void;
}) {
    const id = useId();
    return (
        <DataTable label="Investimentos" className={styles.choices}>
            <thead>
                <tr>
                    <th scope="col">
                        <span className="visually-hidden">Ligar</span>
                    </th>
                    <th scope="col">Investimento</th>
                    <th scope="col" data-align="end">
                        Saldo
                    </th>
                </tr>
            </thead>
            <tbody>
                {options.map((investment) => (
                    <tr key={investment.id}>
                        <td>
                            <input
                                type="checkbox"
                                id={`${id}-${investment.id}`}
                                checked={selected.includes(investment.id)}
                                onChange={(event) =>
                                    onChange(
                                        event.target.checked
                                            ? [...selected, investment.id]
                                            : selected.filter((item) => item !== investment.id),
                                    )
                                }
                            />
                        </td>
                        <td>
                            <label htmlFor={`${id}-${investment.id}`}>{investment.name}</label>
                        </td>
                        <td data-align="end">
                            {investment.balanceInCents === null
                                ? 'Sem saldo'
                                : formatCurrency(BigInt(investment.balanceInCents))}
                        </td>
                    </tr>
                ))}
            </tbody>
        </DataTable>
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

/**
 * "Ligar investimentos": the investments whose latest balances make up the
 * goal's saved amount. None checked keeps (or makes) the goal manual again.
 */
export function GoalInvestmentsDialog({
    goal,
    investments,
    onClose,
    onSaved,
}: {
    goal: GoalRow;
    investments: GoalInvestmentOption[];
    onClose: () => void;
    onSaved?: (message: string) => void;
}) {
    const [selected, setSelected] = useState(() => goal.investments.map((investment) => investment.id));
    // An archived investment already linked stays in the list, so saving does not drop it silently.
    const options = [
        ...investments,
        ...goal.investments
            .filter((linked) => linked.archived)
            .map((linked) => ({ id: linked.id, name: `${linked.name} (arquivado)`, balanceInCents: null })),
    ];

    async function submit() {
        const result = await setGoalInvestmentsAction(goal.id, selected);
        if (!result.ok) throw new Error('Não foi possível ligar os investimentos.');
        // Other goals sharing these investments change too: the page reloads every goal.
        expectServerRender();
        onSaved?.(
            selected.length
                ? 'Investimentos ligados. O valor reservado segue os saldos deles.'
                : 'A meta voltou a ser registrada à mão.',
        );
    }

    return (
        <FormDialog
            title="Ligar investimentos"
            intro={`O saldo dos marcados passa a ser o valor reservado de ${goal.name}.`}
            submitLabel="Salvar"
            columns="one"
            onClose={onClose}
            onSubmit={submit}
        >
            {options.length ? (
                <InvestmentChoices options={options} selected={selected} onChange={setSelected} />
            ) : (
                <p className={kit.hint}>Nenhum investimento ativo. Cadastre um em Investimentos para ligá-lo à meta.</p>
            )}
            <p className={kit.hint}>
                Um investimento em mais de uma meta é dividido igualmente entre elas.{' '}
                {goal.investments.length
                    ? 'Desmarque todos para voltar a registrar o valor à mão.'
                    : 'Com investimentos ligados, a meta não aceita movimentações à mão; desligando todos, o valor registrado volta.'}
            </p>
        </FormDialog>
    );
}

/** A button that opens one of the goal dialogs, with the confirmation shown after it closes. */
export function GoalDialogButton({
    dialog,
    goal,
    investments = [],
    variant = 'primary',
    children,
}: {
    dialog: 'goal' | 'movement';
    goal?: { id: string; name: string };
    /** For a new goal: the unarchived investments it can be linked to. */
    investments?: readonly GoalInvestmentOption[];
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
            {open && dialog === 'goal' && <GoalDialog investments={investments} onClose={close} onSaved={setMessage} />}
            {open && dialog === 'movement' && goal && (
                <GoalMovementDialog goal={goal} onClose={close} onSaved={setMessage} />
            )}
            <FormFeedback message={message} />
        </>
    );
}
