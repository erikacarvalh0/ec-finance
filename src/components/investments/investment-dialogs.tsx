'use client';

import { useState, type RefObject } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Input } from '@erikacarvalho/design-system/Input';
import { Select as DsSelect } from '@erikacarvalho/design-system/Select';
import { Button } from '@/components/ecds-v1/compat';
import { AppDialog } from '@/components/app-dialog';
import { DatePicker } from '@/components/DatePicker';
import { anyText } from '@/components/form-kit/any-text';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';
import { FormDialog, type FormValues as Values } from '@/components/form-kit/form-dialog';
import { usePushLiveItems, useUpdateLiveItems, type LiveRow } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { refreshServerData } from '@/components/server-render/watchdog';
import { createInvestmentAction } from '@/app/(app)/investments/actions';
import {
    addInvestmentCashflowAction,
    addInvestmentSnapshotAction,
    setInvestmentArchivedAction,
    updateInvestmentAction,
} from '@/app/(app)/investments/[id]/actions';
import { cashflowItem, snapshotItem } from '@/app/(app)/investments/[id]/rows';
import { investmentRow } from '@/app/(app)/investments/row-view';
import { currentDate } from '@/lib/local-date';
import { errorText } from '@/lib/error-text';
import { parseReaisToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';
import { INVESTMENT_TYPE_OPTIONS } from './investment-options';

/** What the edit, archive and update dialogs need to know about an investment. */
export type InvestmentSummary = {
    id: string;
    name: string;
    type: string | null;
    institution: string | null;
    product: string | null;
    contractedRate: string | null;
    archived: boolean;
};

const text = (values: Values, key: string) => String(values[key] ?? '').trim();

function validateName(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    if (value.trim().length > 120) return 'Use até 120 caracteres.';
}

function validatePositive(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    const cents = parseReaisToCents(value);
    if (cents === null || cents <= BigInt(0)) return 'Informe um valor maior que zero.';
}

function validateBalance(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    if (parseReaisToCents(value) === null) return 'Informe um valor válido.';
}

/** The option that asks for an institution not used yet. */
const OTHER_INSTITUTION = 'other:new';

/** "Novo investimento" (with the first balance) or "Editar investimento" (name, type, institution…). */
export function InvestmentDialog({
    investment,
    institutions = [],
    onClose,
    onSaved,
    onCreated,
    returnFocusTo,
}: {
    investment?: InvestmentSummary;
    institutions?: string[];
    onClose: () => void;
    onSaved?: (message: string) => void;
    /**
     * Gets the new investment when it is created from another form ("Nova meta"). That
     * page is then not refreshed, since a reload would lose what was typed there.
     */
    onCreated?: (created: { id: string; name: string; balanceInCents: string | null }) => void;
    returnFocusTo?: RefObject<HTMLElement | null>;
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const pushRows = usePushLiveItems<LiveRow>(LIVE_LISTS.investments);
    const [appliedAt, setAppliedAt] = useState(currentDate());
    const [pickedInstitution, setPickedInstitution] = useState('');
    // Institutions already used are picked from a list; a new one is typed.
    const listed = institutions.length > 0;
    const newInstitution = listed && pickedInstitution === OTHER_INSTITUTION;

    async function submit(values: Values) {
        const fields = {
            name: text(values, 'name'),
            type: text(values, 'type'),
            institution: listed && !newInstitution ? pickedInstitution : text(values, 'institution'),
            product: text(values, 'product'),
            contractedRate: text(values, 'contractedRate'),
        };
        if (investment) {
            const result = await updateInvestmentAction(investment.id, fields);
            if (!result.ok) throw new Error('Não foi possível salvar o investimento.');
            onSaved?.('Investimento atualizado.');
        } else {
            const maturityAt = text(values, 'maturityAt');
            const applied = text(values, 'appliedAt');
            if (!fields.type) throw new Error('Selecione o tipo.');
            if (!applied) throw new Error('Informe a data de aplicação.');
            if (maturityAt && maturityAt < applied) throw new Error('O vencimento não pode ser anterior à aplicação.');
            const payloadAmount = parseReaisToCents(text(values, 'amount'))?.toString();
            const payload = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== ''));
            // The action revalidates the page and returns the new row, shown right away (see live-list).
            const result = await createInvestmentAction(
                {
                    ...payload,
                    appliedAt: applied,
                    ...(maturityAt ? { maturityAt } : {}),
                    amountInCents: payloadAmount,
                },
                // The query string filters the portfolio page only.
                onCreated ? '' : (searchParams?.toString() ?? ''),
            );
            if (!result.ok) throw new Error('Não foi possível salvar o investimento.');
            pushRows(result.data.map(investmentRow));
            onSaved?.('Investimento cadastrado.');
            const [created] = result.data;
            if (onCreated && created) {
                onCreated({ id: created.id, name: fields.name, balanceInCents: payloadAmount ?? null });
                return;
            }
        }
        refreshServerData(router);
    }

    return (
        <FormDialog
            title={investment ? 'Editar investimento' : 'Novo investimento'}
            intro={
                investment
                    ? 'Atualize os dados do investimento. Saldos e movimentações ficam como estão.'
                    : 'Cadastre o investimento com o valor aplicado; ele vira o primeiro saldo.'
            }
            submitLabel={investment ? 'Salvar alterações' : 'Cadastrar investimento'}
            onClose={onClose}
            onSubmit={submit}
            returnFocusTo={returnFocusTo}
        >
            <Input
                name="name"
                label="Descrição"
                defaultValue={investment?.name ?? ''}
                isRequired
                validate={validateName}
                customClass={kit.wide}
            />
            {investment ? <></> : <MoneyInput name="amount" label="Valor aplicado" validate={validatePositive} />}
            <DsSelect
                name="type"
                label="Tipo"
                options={
                    investment
                        ? [{ value: '', label: 'Não informado' }, ...INVESTMENT_TYPE_OPTIONS]
                        : INVESTMENT_TYPE_OPTIONS
                }
                defaultValue={investment ? (investment.type ?? '') : undefined}
                placeholder="Selecione"
                isRequired={!investment}
            />
            {listed ? (
                <DsSelect
                    name="pickedInstitution"
                    label="Instituição"
                    options={[
                        ...institutions.map((name) => ({ value: name, label: name })),
                        { value: OTHER_INSTITUTION, label: 'Outra instituição' },
                    ]}
                    placeholder="Selecione"
                    onValueChange={setPickedInstitution}
                />
            ) : (
                <Input
                    name="institution"
                    label="Instituição"
                    defaultValue={investment?.institution ?? ''}
                    validate={anyText}
                />
            )}
            {newInstitution ? <Input name="institution" label="Nome da instituição" isRequired /> : <></>}
            <Input name="product" label="Ativo / produto" defaultValue={investment?.product ?? ''} validate={anyText} />
            {investment ? (
                <></>
            ) : (
                <>
                    <DatePicker
                        name="appliedAt"
                        label="Data de aplicação"
                        type="date"
                        required
                        max={currentDate()}
                        value={appliedAt}
                        onChange={(event) => setAppliedAt(event.target.value)}
                    />
                    <DatePicker name="maturityAt" label="Vencimento" type="date" min={appliedAt} />
                </>
            )}
            <Input
                name="contractedRate"
                label="Taxa / rentabilidade"
                defaultValue={investment?.contractedRate ?? ''}
                validate={anyText}
                // Alone on the last row it takes the whole width.
                customClass={investment || newInstitution ? undefined : kit.wide}
            />
        </FormDialog>
    );
}

/** "Atualizar saldo" (a new valuation) or, with `snapshot`, "Corrigir saldo". */
export function SnapshotDialog({
    investment,
    snapshot,
    onClose,
    onSaved,
    returnFocusTo,
}: {
    investment: Pick<InvestmentSummary, 'id' | 'name'>;
    snapshot?: { id: string; amountInCents: string; recordedAt: string };
    onClose: () => void;
    onSaved?: (message: string) => void;
    returnFocusTo?: RefObject<HTMLElement | null>;
}) {
    const router = useRouter();
    const pushSnapshots = usePushLiveItems<LiveRow>(LIVE_LISTS.investmentSnapshots(investment.id));
    const updateSnapshots = useUpdateLiveItems<LiveRow>(LIVE_LISTS.investmentSnapshots(investment.id));

    async function submit(values: Values) {
        const amountInCents = parseReaisToCents(text(values, 'amount'))?.toString();
        const recordedAt = text(values, 'recordedAt');
        if (!amountInCents) throw new Error('Informe um valor válido.');
        if (snapshot) {
            const response = await sendJson(
                `/api/investments/${encodeURIComponent(investment.id)}/snapshots/${encodeURIComponent(snapshot.id)}`,
                {
                    method: 'PATCH',
                    body: { amountInCents, recordedAt },
                    errorMessage: 'Não foi possível corrigir o saldo.',
                    preferApiError: false,
                },
            );
            const saved = (await response.json().catch(() => null)) as { snapshot?: typeof snapshot } | null;
            if (saved?.snapshot)
                updateSnapshots({ upsert: [snapshotItem(investment.id, investment.name, saved.snapshot)] });
            onSaved?.('Saldo corrigido.');
        } else {
            const result = await addInvestmentSnapshotAction(investment.id, { amountInCents, recordedAt });
            if (!result.ok) throw new Error('Não foi possível atualizar o saldo.');
            // Shown in the table right away; the refresh still updates the indicators (see live-list).
            pushSnapshots(result.data.map((item) => snapshotItem(investment.id, investment.name, item)));
            onSaved?.('Saldo atualizado.');
        }
        refreshServerData(router);
    }

    return (
        <FormDialog
            title={snapshot ? 'Corrigir saldo' : 'Atualizar saldo'}
            intro={
                snapshot
                    ? `Corrija o valor ou a data deste saldo de ${investment.name}.`
                    : `Informe quanto ${investment.name} vale hoje, como aparece no banco ou na corretora.`
            }
            submitLabel={snapshot ? 'Salvar correção' : 'Registrar saldo'}
            onClose={onClose}
            onSubmit={submit}
            returnFocusTo={returnFocusTo}
        >
            <MoneyInput
                name="amount"
                label="Saldo"
                defaultValueInCents={snapshot?.amountInCents}
                validate={validateBalance}
            />
            <DatePicker
                name="recordedAt"
                label="Data do saldo"
                type="date"
                required
                max={currentDate()}
                defaultValue={snapshot?.recordedAt ?? currentDate()}
            />
        </FormDialog>
    );
}

/** "Registrar movimentação": an aporte or a resgate. */
export function CashflowDialog({
    investment,
    onClose,
    onSaved,
    returnFocusTo,
}: {
    investment: Pick<InvestmentSummary, 'id' | 'name'>;
    onClose: () => void;
    onSaved?: (message: string) => void;
    returnFocusTo?: RefObject<HTMLElement | null>;
}) {
    const router = useRouter();
    const pushCashflows = usePushLiveItems<LiveRow>(LIVE_LISTS.investmentCashflows(investment.id));

    async function submit(values: Values) {
        const result = await addInvestmentCashflowAction(investment.id, {
            type: text(values, 'type') || 'DEPOSIT',
            amountInCents: parseReaisToCents(text(values, 'amount'))?.toString() ?? '',
            occurredAt: text(values, 'occurredAt'),
        });
        if (!result.ok)
            throw new Error(
                result.error === 'Movimentações devem ser posteriores à referência.'
                    ? result.error
                    : 'Não foi possível registrar a movimentação.',
            );
        pushCashflows(result.data.map(cashflowItem));
        onSaved?.('Movimentação registrada.');
        refreshServerData(router);
    }

    return (
        <FormDialog
            title="Registrar movimentação"
            intro={`Registre um aporte ou um resgate em ${investment.name}.`}
            submitLabel="Registrar movimentação"
            onClose={onClose}
            onSubmit={submit}
            returnFocusTo={returnFocusTo}
        >
            <DsSelect
                name="type"
                label="Movimentação"
                defaultValue="DEPOSIT"
                options={[
                    { value: 'DEPOSIT', label: 'Aporte' },
                    { value: 'WITHDRAWAL', label: 'Resgate' },
                ]}
                isRequired
            />
            <MoneyInput name="amount" label="Valor" validate={validatePositive} />
            <DatePicker
                name="occurredAt"
                label="Data da movimentação"
                type="date"
                required
                max={currentDate()}
                defaultValue={currentDate()}
                customClass={kit.wide}
            />
        </FormDialog>
    );
}

/** Asks before archiving (or restoring) an investment. */
export function ArchiveInvestmentDialog({
    investment,
    onClose,
    onSaved,
    returnFocusTo,
}: {
    investment: Pick<InvestmentSummary, 'id' | 'name' | 'archived'>;
    onClose: () => void;
    onSaved?: (message: string) => void;
    returnFocusTo?: RefObject<HTMLElement | null>;
}) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const restoring = investment.archived;

    async function confirm() {
        setBusy(true);
        setError('');
        try {
            const result = await setInvestmentArchivedAction(investment.id, !restoring);
            if (!result.ok) throw new Error();
            onSaved?.(restoring ? 'Investimento restaurado.' : 'Investimento arquivado.');
            refreshServerData(router);
            onClose();
        } catch (failure) {
            setError(
                errorText(
                    failure,
                    restoring
                        ? 'Não foi possível restaurar o investimento.'
                        : 'Não foi possível arquivar o investimento.',
                ),
            );
        } finally {
            setBusy(false);
        }
    }

    return (
        <AppDialog
            title={restoring ? `Restaurar ${investment.name}?` : `Arquivar ${investment.name}?`}
            onClose={onClose}
            busy={busy}
            returnFocusTo={returnFocusTo}
        >
            <p className={kit.intro}>
                {restoring
                    ? 'O investimento volta a aparecer como ativo na carteira.'
                    : 'O saldo continua nos totais e o histórico é preservado. Você pode restaurá-lo depois.'}
            </p>
            <div className={kit.actions}>
                <Button type="button" variant="secondary" onClick={onClose} disabled={busy}>
                    Cancelar
                </Button>
                <Button type="button" onClick={confirm} disabled={busy}>
                    {busy ? 'Salvando…' : restoring ? 'Restaurar' : 'Arquivar'}
                </Button>
            </div>
            <p className={kit.feedback} role="alert">
                {error}
            </p>
        </AppDialog>
    );
}
