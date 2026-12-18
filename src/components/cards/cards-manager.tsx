'use client';
import { useState, useRef, type ComponentProps, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Form } from '@erikacarvalho/design-system/Form';
import { Input } from '@erikacarvalho/design-system/Input';
import { Select as DsSelect } from '@erikacarvalho/design-system/Select';
import { refreshServerData } from '@/components/server-render/watchdog';
import { Button, Card as Panel, Input as CompatInput, Select } from '@/components/ecds-v1/compat';
import { confirmSaved } from '@/components/FormFeedback';
import styles from '@/app/(app)/cards/page.module.css';
import { useLiveItems, usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { formatCurrency, parseReaisToCents } from '@/lib/money';
import { FilterBar, FormField } from '@/components/form-field';
import { formatMonth } from '@/lib/format';
import { MonthField } from '@/components/form-field/month-field';
import { PageHeader } from '@/components/page-header';
import { TableFooter, usePaging } from '@/components/table-footer';
import { DataTable } from '@/components/data-table';
import { EmptyState } from '@/components/empty-state';
import { AppDialog } from '@/components/app-dialog';
import { RowActions } from '@/components/row-actions';
import { MoneyInput } from '@/components/form-kit/money-input';
import kit from '@/components/form-kit/fields.module.css';

type Card = {
    id: string;
    name: string;
    closingDay: number | null;
    dueDay: number | null;
    /** Which month's balance pays the invoices (see ledger/build). */
    paymentMonth?: 'CLOSING' | 'DUE';
    creditLimitInCents: string | null;
    archivedAt: string | null;
    estimate?: { used: string; available: string } | null;
};

const PAYMENT_MONTH_OPTIONS = [
    { value: 'CLOSING', label: 'No mês em que a fatura fecha' },
    { value: 'DUE', label: 'No mês do vencimento' },
];

const DAY_OPTIONS = Array.from({ length: 31 }, (_, index) => ({
    value: String(index + 1),
    label: String(index + 1),
}));

export function CardsManager({
    cards: serverCards,
    month,
    selected,
    aside,
    children,
}: {
    cards: Card[];
    month: string;
    selected: string[];
    /** Card beside "Meus cartões", a third of the row. */
    aside?: ReactNode;
    children: ReactNode;
}) {
    // Includes cards just created in the dialog, before the page re-renders (see live-list).
    const cards = useLiveItems(LIVE_LISTS.cards, serverCards);
    const router = useRouter(),
        [search, setSearch] = useState(''),
        [cardId, setCardId] = useState(selected.length === 1 ? selected[0] : ''),
        [period, setPeriod] = useState(month),
        [editing, setEditing] = useState<Card | 'new' | null>(null);
    const [archived, setArchived] = useState(false),
        [archiveError, setArchiveError] = useState(''),
        [archiveBusy, setArchiveBusy] = useState(false);
    async function archive(c: Card) {
        if (
            archiveBusy ||
            !window.confirm(c.archivedAt ? 'Restaurar cartão?' : 'Arquivar cartão? As faturas serão preservadas.')
        )
            return;
        setArchiveBusy(true);
        setArchiveError('');
        try {
            const response = await fetch('/api/cards/' + encodeURIComponent(c.id), {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ archived: !c.archivedAt }),
            });
            if (!response.ok) throw Error();
            refreshServerData(router);
            confirmSaved(c.archivedAt ? 'Cartão restaurado.' : 'Cartão arquivado.');
        } catch {
            setArchiveError('Não foi possível atualizar o cartão.');
        } finally {
            setArchiveBusy(false);
        }
    }
    const hasArchived = cards.some((c) => c.archivedAt),
        filtered = cards
            .filter((c) => Boolean(c.archivedAt) === archived)
            .filter((c) => c.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR')));
    const paging = usePaging(filtered);
    function apply(id: string, value = period) {
        const q = new URLSearchParams({ month: value });
        if (id) q.append('cardId', id);
        router.push('/cards?' + q);
    }
    return (
        <>
            <PageHeader
                title="Cartões e faturas"
                description="Organize seus cartões, acompanhe as faturas e consulte as compras vinculadas."
                actions={<Button onClick={() => setEditing('new')}>Novo cartão</Button>}
            />
            <FilterBar
                summary={[formatMonth(period), cards.find((c) => c.id === cardId)?.name ?? 'Todos os cartões']}
                onSubmit={(event) => {
                    event.preventDefault();
                    apply(cardId);
                }}
            >
                <MonthField label="Mês de referência" value={period} onChange={setPeriod} required />
                <Select
                    name="cardId"
                    label="Cartão"
                    value={cardId}
                    onValueChange={setCardId}
                    options={[
                        { value: '', label: 'Todos os cartões' },
                        ...cards.filter((c) => !c.archivedAt).map((c) => ({ value: c.id, label: c.name })),
                    ]}
                />
            </FilterBar>
            {children}
            <div className={styles.row}>
                <Panel padding="lg">
                    <header className={styles.sectionHeader}>
                        <h2>{archived ? 'Cartões arquivados' : 'Meus cartões'}</h2>
                        {(archived || hasArchived) && (
                            <Button
                                variant="secondary"
                                onClick={() => {
                                    setArchived(!archived);
                                    paging.reset();
                                }}
                            >
                                {archived ? 'Ver cartões ativos' : 'Cartões arquivados'}
                            </Button>
                        )}
                    </header>
                    <p role="status" className={kit.feedback}>
                        {archiveError}
                    </p>
                    <FilterBar collapsible={false} onSubmit={(event) => event.preventDefault()}>
                        <FormField label="Buscar cartão" wide>
                            <CompatInput
                                type="search"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    paging.reset();
                                }}
                            />
                        </FormField>
                    </FilterBar>
                    {!filtered.length ? (
                        <EmptyState
                            message={cards.length ? 'Nenhum cartão encontrado.' : 'Nenhum cartão cadastrado.'}
                        />
                    ) : (
                        <DataTable label="Meus cartões" cards>
                            <thead>
                                <tr>
                                    <th scope="col">Cartão</th>
                                    <th scope="col">Fechamento</th>
                                    <th scope="col">Vencimento</th>
                                    <th scope="col" data-align="end">
                                        Limite informado
                                    </th>
                                    <th scope="col">Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {paging.visible.map((c) => (
                                    <tr key={c.id}>
                                        <td data-card="title">{c.name}</td>
                                        <td data-card="start" data-label="Fechamento">
                                            {c.closingDay ? `Dia ${c.closingDay}` : 'Não informado'}
                                        </td>
                                        <td data-card="end" data-label="Vencimento">
                                            {c.dueDay ? `Dia ${c.dueDay}` : 'Não informado'}
                                        </td>
                                        <td data-card="wide" data-label="Limite informado" data-align="end">
                                            {c.creditLimitInCents === null
                                                ? 'Não informado'
                                                : formatCurrency(Number(c.creditLimitInCents))}
                                            {c.estimate && (
                                                <>
                                                    <small className={styles.identifier}>
                                                        Uso estimado: {formatCurrency(Number(c.estimate.used))}
                                                    </small>
                                                    <small className={styles.identifier}>
                                                        Disponível estimado:{' '}
                                                        {formatCurrency(Number(c.estimate.available))}
                                                    </small>
                                                </>
                                            )}
                                        </td>
                                        <td data-card="actions">
                                            <RowActions
                                                label={'Ações de ' + c.name}
                                                items={[
                                                    ...(c.archivedAt
                                                        ? []
                                                        : [
                                                              {
                                                                  label: 'Ver faturas',
                                                                  onSelect: () => {
                                                                      setCardId(c.id);
                                                                      apply(c.id);
                                                                  },
                                                              },
                                                              { label: 'Editar cartão', onSelect: () => setEditing(c) },
                                                          ]),
                                                    {
                                                        label: c.archivedAt ? 'Restaurar cartão' : 'Arquivar cartão',
                                                        onSelect: () => archive(c),
                                                        disabled: archiveBusy,
                                                    },
                                                ]}
                                            />
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </DataTable>
                    )}
                    {cards.some((c) => c.estimate) && (
                        <p className={kit.hint}>
                            O uso estimado soma as compras e parcelas registradas que ainda não foram pagas, inclusive
                            as de faturas futuras. Por isso ele costuma ser maior que o total de uma fatura.
                        </p>
                    )}
                    <TableFooter label="Paginação dos cartões" noun="cartões" {...paging.footer} />
                </Panel>
                {aside}
            </div>
            {editing && <CardDialog card={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />}
        </>
    );
}

function validateName(value: string) {
    if (value.trim().length > 100) return 'Use até 100 caracteres.';
}

function validateLimit(value: string) {
    if (!value.trim()) return;
    const cents = parseReaisToCents(value);
    if (cents === null || cents <= BigInt(0)) return 'Informe um limite maior que zero.';
}

const monthLabel = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** The invoice open today for a card that closes on `closingDay` (the month it closes in, see cards/invoice). */
function openInvoicePeriod(closingDay: number, today = new Date()) {
    const year = today.getFullYear(),
        month = today.getMonth();
    const closing = Math.min(closingDay, new Date(Date.UTC(year, month + 1, 0)).getUTCDate());
    return new Date(Date.UTC(year, today.getDate() >= closing ? month + 1 : month, 1));
}

/** Invoices a new cycle can start from: a year back (the bank may have changed it already) to a year ahead. */
function invoiceOptions(closingDay: number) {
    const open = openInvoicePeriod(closingDay);
    return Array.from({ length: 25 }, (_, index) => {
        const date = new Date(Date.UTC(open.getUTCFullYear(), open.getUTCMonth() - 12 + index, 1));
        const value = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;
        const label = monthLabel.format(date);
        return { value, label: index === 12 ? `${label} (fatura aberta)` : label };
    });
}

function CardDialog({ card, close }: { card?: Card; close: () => void }) {
    const dirty = useRef(false);
    // Editing the days of a card that has them: they apply from an invoice on (earlier ones keep theirs).
    const [days, setDays] = useState({ closing: String(card?.closingDay ?? ''), due: String(card?.dueDay ?? '') });
    const cycleChanged =
        !!card?.closingDay &&
        !!card.dueDay &&
        (days.closing !== String(card.closingDay) || days.due !== String(card.dueDay));
    const saving = useRef(false);
    const [busy, setBusy] = useState(false),
        [error, setError] = useState('');
    const router = useRouter(),
        pushCards = usePushLiveItems<Card>(LIVE_LISTS.cards);

    const save: NonNullable<ComponentProps<typeof Form>['handleSubmit']> = async (values) => {
        if (saving.current) return;
        saving.current = true;
        const text = (key: string) => String(values[key] ?? '').trim();
        const limit = text('limit');
        setBusy(true);
        setError('');
        try {
            const res = await fetch(card ? '/api/cards/' + encodeURIComponent(card.id) : '/api/cards', {
                method: card ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: text('name'),
                    closingDay: Number(text('closingDay')),
                    dueDay: Number(text('dueDay')),
                    paymentMonth: text('paymentMonth') === 'DUE' ? 'DUE' : 'CLOSING',
                    creditLimitInCents: limit ? (parseReaisToCents(limit)?.toString() ?? null) : null,
                    ...(cycleChanged && text('effectiveFrom') ? { effectiveFrom: text('effectiveFrom') } : {}),
                }),
            });
            if (!res.ok) {
                // A 409 explains itself (e.g. a cycle that can't change once the card has purchases).
                const body =
                    res.status === 409 ? ((await res.json().catch(() => null)) as { error?: string } | null) : null;
                throw Error(body?.error ?? '');
            }
            if (!card) {
                const { card: created } = (await res.json()) as { card: Card };
                pushCards([{ ...created, estimate: null }]);
            }
            dirty.current = false;
            // Not through the dialog's FormFeedback: the dialog closes before it could send it.
            confirmSaved('Cartão salvo.');
            refreshServerData(router);
            close();
        } catch (failure) {
            setError((failure instanceof Error && failure.message) || 'Não foi possível salvar o cartão.');
        } finally {
            saving.current = false;
            setBusy(false);
        }
    };

    return (
        <AppDialog
            title={card ? 'Editar cartão' : 'Novo cartão'}
            onClose={close}
            busy={busy}
            isDirty={() => dirty.current}
        >
            <p className={kit.intro}>
                {card ? 'Atualize os dados do cartão.' : 'Cadastre um cartão para acompanhar as faturas.'}
            </p>
            <fieldset
                className={kit.plain}
                disabled={busy}
                onChange={() => {
                    dirty.current = true;
                }}
            >
                <Form
                    customClass={[kit.fields, kit.two].join(' ')}
                    handleSubmit={save}
                    buttonText={busy ? 'Salvando…' : card ? 'Salvar alterações' : 'Cadastrar cartão'}
                >
                    <Input
                        name="name"
                        label="Nome do cartão"
                        defaultValue={card?.name ?? ''}
                        isRequired
                        validate={validateName}
                        customClass={kit.wide}
                    />
                    <DsSelect
                        name="closingDay"
                        label="Dia do fechamento"
                        options={DAY_OPTIONS}
                        defaultValue={card?.closingDay ? String(card.closingDay) : undefined}
                        placeholder="Selecione"
                        isRequired
                        onValueChange={(value) => {
                            dirty.current = true;
                            setDays((current) => ({ ...current, closing: value }));
                        }}
                    />
                    <DsSelect
                        name="dueDay"
                        label="Dia do vencimento"
                        options={DAY_OPTIONS}
                        defaultValue={card?.dueDay ? String(card.dueDay) : undefined}
                        placeholder="Selecione"
                        isRequired
                        onValueChange={(value) => {
                            dirty.current = true;
                            setDays((current) => ({ ...current, due: value }));
                        }}
                    />
                    <DsSelect
                        name="paymentMonth"
                        label="Quando você paga a fatura?"
                        options={PAYMENT_MONTH_OPTIONS}
                        defaultValue={card?.paymentMonth ?? 'CLOSING'}
                        isRequired
                        customClass={kit.wide}
                        onValueChange={() => {
                            dirty.current = true;
                        }}
                    />
                    <p className={[kit.hint, kit.wide].join(' ')}>
                        Define em que mês a fatura entra no saldo. Ex.: fecha no dia 26 e vence no dia 3. Se você paga
                        antes do fim do mês, a fatura de novembro sai do saldo de novembro; se paga no vencimento, sai
                        do saldo de dezembro. Mudar esta opção muda o mês de todas as faturas do cartão.
                    </p>
                    {cycleChanged && card?.closingDay ? (
                        <DsSelect
                            name="effectiveFrom"
                            label="Novas datas valem a partir da fatura de"
                            options={invoiceOptions(card.closingDay)}
                            defaultValue={invoiceOptions(card.closingDay)[12].value}
                            isRequired
                            customClass={kit.wide}
                        />
                    ) : (
                        <></>
                    )}
                    {cycleChanged ? (
                        <p className={[kit.hint, kit.wide].join(' ')}>
                            As faturas anteriores continuam com o fechamento e o vencimento de antes. Compras feitas a
                            partir do último fechamento antigo entram nesta fatura.
                        </p>
                    ) : (
                        <></>
                    )}
                    <MoneyInput
                        name="limit"
                        label="Limite informado"
                        defaultValueInCents={card?.creditLimitInCents}
                        isRequired={false}
                        validate={validateLimit}
                        customClass={kit.wide}
                    />
                    <p className={[kit.hint, kit.wide].join(' ')}>
                        Compras feitas no dia do fechamento já entram na fatura seguinte. Se o dia não existir no mês,
                        vale o último dia do mês. Deixe o limite vazio se não quiser informá-lo.
                    </p>
                </Form>
            </fieldset>
            <p className={kit.feedback} role="alert">
                {error}
            </p>
        </AppDialog>
    );
}
