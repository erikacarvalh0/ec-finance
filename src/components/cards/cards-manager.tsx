'use client';
import { useState, useRef, useEffect, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { refreshServerData } from '@/components/server-render/watchdog';
import { Button, Input, Select } from '@/components/ecds-v1/compat';
import { FormFeedback, useFormConfirmation } from '@/components/FormFeedback';
import styles from '@/app/(app)/cards/page.module.css';
import { PAGE_SIZE_OPTIONS } from '@/components/finance/select-options';
import { useLiveItems, usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { formatCurrency } from '@/lib/money';
import { FilterBar, FormField } from '@/components/form-field';
import { MonthField } from '@/components/form-field/month-field';
type Card = {
    id: string;
    name: string;
    closingDay: number | null;
    dueDay: number | null;
    creditLimitInCents: string | null;
    archivedAt: string | null;
    estimate?: { used: string; available: string } | null;
};
export function CardsManager({
    cards: serverCards,
    month,
    selected,
    children,
}: {
    cards: Card[];
    month: string;
    selected: string[];
    children: ReactNode;
}) {
    // Includes cards just created in the dialog, before the page re-renders (see live-list).
    const cards = useLiveItems(LIVE_LISTS.cards, serverCards);
    const router = useRouter(),
        [search, setSearch] = useState(''),
        [filterSearch, setFilterSearch] = useState(''),
        [ids, setIds] = useState(selected),
        [period, setPeriod] = useState(month),
        [size, setSize] = useState(10),
        [page, setPage] = useState(1),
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
        } catch {
            setArchiveError('Não foi possível atualizar o cartão.');
        } finally {
            setArchiveBusy(false);
        }
    }
    const filtered = cards
            .filter((c) => Boolean(c.archivedAt) === archived)
            .filter((c) => c.name.toLocaleLowerCase('pt-BR').includes(search.toLocaleLowerCase('pt-BR'))),
        pages = Math.max(1, Math.ceil(filtered.length / size)),
        current = Math.min(page, pages);
    function apply(values: string[]) {
        const q = new URLSearchParams({ month: period });
        values.forEach((id) => q.append('cardId', id));
        router.push('/cards?' + q);
    }
    return (
        <>
            <header className={styles.header}>
                <div>
                    <h1>Cartões e faturas</h1>
                    <p>Organize seus cartões, acompanhe as faturas e consulte as compras vinculadas.</p>
                </div>
                <Button onClick={() => setEditing('new')}>+ Novo cartão</Button>
            </header>
            <FilterBar
                className={styles.periodFilters}
                onSubmit={(event) => {
                    event.preventDefault();
                    apply(ids);
                }}
                actions={<Button type="submit">Aplicar filtros</Button>}
            >
                <MonthField label="Competência" value={period} onChange={setPeriod} />
                <details>
                    <summary>Cartões: {ids.length ? ids.length + ' selecionado(s)' : 'Todos'}</summary>
                    <FormField label="Buscar cartão">
                        <Input value={filterSearch} onChange={(e) => setFilterSearch(e.target.value)} />
                    </FormField>
                    <Button variant="secondary" onClick={() => setIds([])}>
                        Todos os cartões
                    </Button>
                    {cards
                        .filter((c) => c.name.toLowerCase().includes(filterSearch.toLowerCase()))
                        .map((c) => (
                            <label key={c.id} className={styles.check}>
                                <Input
                                    type="checkbox"
                                    checked={ids.includes(c.id)}
                                    onChange={(e) =>
                                        setIds((old) =>
                                            e.target.checked ? [...old, c.id] : old.filter((id) => id !== c.id),
                                        )
                                    }
                                />
                                {c.name} · {c.id.slice(-6)}
                            </label>
                        ))}
                </details>
            </FilterBar>
            {children}
            <section className={styles.card}>
                <h2>{archived ? 'Cartões arquivados' : 'Meus cartões'}</h2>
                <Button
                    variant="secondary"
                    onClick={() => {
                        setArchived(!archived);
                        setPage(1);
                    }}
                >
                    {archived ? 'Cartões ativos' : 'Cartões arquivados'}
                </Button>
                <p role="status">{archiveError}</p>
                <div className={styles.filters}>
                    <FormField label="Buscar cartão">
                        <Input
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(1);
                            }}
                        />
                    </FormField>
                    <Select
                        name="size"
                        label="Itens por página"
                        value={String(size)}
                        onValueChange={(value) => {
                            setSize(Number(value));
                            setPage(1);
                        }}
                        options={PAGE_SIZE_OPTIONS}
                    />
                </div>
                {!filtered.length ? (
                    <p>{cards.length ? 'Nenhum cartão encontrado.' : 'Nenhum cartão cadastrado.'}</p>
                ) : (
                    <div className={styles.scroll}>
                        <table>
                            <thead>
                                <tr>
                                    <th>Cartão</th>
                                    <th>Fechamento</th>
                                    <th>Vencimento</th>
                                    <th>Limite informado</th>
                                    <th>Ações</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filtered.slice((current - 1) * size, current * size).map((c) => (
                                    <tr key={c.id}>
                                        <td>
                                            {c.name}
                                            <small className={styles.identifier}>ID {c.id.slice(-6)}</small>
                                        </td>
                                        <td>{c.closingDay ?? 'Não informado'}</td>
                                        <td>{c.dueDay ?? 'Não informado'}</td>
                                        <td className={styles.amount}>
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
                                        <td>
                                            <details>
                                                <summary aria-label={'Ações de ' + c.name}>…</summary>
                                                <Button
                                                    variant="ghost"
                                                    onClick={() => {
                                                        setIds([c.id]);
                                                        apply([c.id]);
                                                    }}
                                                >
                                                    Ver faturas
                                                </Button>
                                                <Button variant="ghost" onClick={() => setEditing(c)}>
                                                    Editar
                                                </Button>
                                                <Button
                                                    variant="ghost"
                                                    disabled={archiveBusy}
                                                    onClick={() => archive(c)}
                                                >
                                                    {c.archivedAt ? 'Restaurar' : 'Arquivar'}
                                                </Button>
                                            </details>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                {pages > 1 && (
                    <nav className={styles.pagination} aria-label="Paginação dos cartões">
                        <Button disabled={current === 1} onClick={() => setPage(current - 1)}>
                            Anterior
                        </Button>
                        <span>
                            {current} de {pages}
                        </span>
                        <Button disabled={current === pages} onClick={() => setPage(current + 1)}>
                            Próxima
                        </Button>
                    </nav>
                )}
            </section>
            {editing && <CardDialog card={editing === 'new' ? undefined : editing} close={() => setEditing(null)} />}
        </>
    );
}
function CardDialog({ card, close }: { card?: Card; close: () => void }) {
    const ref = useRef<HTMLDialogElement>(null);
    const [dirty, setDirty] = useState(false),
        [busy, setBusy] = useState(false),
        [errors, setErrors] = useState<Record<string, string>>({});
    const router = useRouter(),
        confirmation = useFormConfirmation(),
        pushCards = usePushLiveItems<Card>(LIVE_LISTS.cards);
    async function save(e: React.FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (busy) return;
        const f = new FormData(e.currentTarget),
            name = String(f.get('name') ?? '').trim(),
            closingDay = Number(f.get('closingDay')),
            dueDay = Number(f.get('dueDay')),
            raw = String(f.get('limit') ?? '').trim(),
            next: Record<string, string> = {};
        if (!name || name.length > 100) next.name = 'Informe um nome válido.';
        for (const [key, value] of [
            ['closingDay', closingDay],
            ['dueDay', dueDay],
        ] as const)
            if (!Number.isInteger(value) || value < 1 || value > 31) next[key] = 'Informe um dia de 1 a 31.';
        const match = /^(\d{1,16})(?:[.,](\d{1,2}))?$/.exec(raw);
        const cents = match ? BigInt(match[1]) * BigInt(100) + BigInt((match[2] ?? '').padEnd(2, '0')) : null;
        if (raw && (!cents || cents <= BigInt(0))) next.limit = 'Informe um limite positivo em reais.';
        setErrors(next);
        if (Object.keys(next).length) return;
        setBusy(true);
        confirmation.clear();
        try {
            const res = await fetch(card ? '/api/cards/' + encodeURIComponent(card.id) : '/api/cards', {
                method: card ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, closingDay, dueDay, creditLimitInCents: cents?.toString() ?? null }),
            });
            if (!res.ok) throw Error();
            if (!card) {
                const { card: created } = (await res.json()) as { card: Card };
                pushCards([{ ...created, estimate: null }]);
            }
            setDirty(false);
            confirmation.confirm('Cartão salvo.');
            refreshServerData(router);
            close();
        } catch {
            setErrors({ form: 'Não foi possível salvar o cartão.' });
        } finally {
            setBusy(false);
        }
    }
    useEffect(() => {
        ref.current?.showModal();
    }, []);
    const dismiss = () => {
        if (!busy && (!dirty || window.confirm('Descartar alterações não salvas?'))) close();
    };
    return (
        <dialog
            ref={ref}
            className={styles.dialog}
            aria-labelledby="card-dialog-title"
            onCancel={(e) => {
                e.preventDefault();
                dismiss();
            }}
        >
            <header className={styles.header}>
                <h2 id="card-dialog-title">{card ? 'Editar cartão' : 'Novo cartão'}</h2>
                <Button aria-label="Fechar" variant="ghost" onClick={dismiss}>
                    ×
                </Button>
            </header>
            <form noValidate onSubmit={save} onChange={() => setDirty(true)} className="finance-form">
                {[
                    ['name', 'Nome do cartão*', card?.name ?? ''],
                    ['closingDay', 'Dia do fechamento*', card?.closingDay ?? ''],
                    ['dueDay', 'Dia do vencimento*', card?.dueDay ?? ''],
                    [
                        'limit',
                        'Limite informado (R$)',
                        card?.creditLimitInCents ? (Number(card.creditLimitInCents) / 100).toFixed(2) : '',
                    ],
                ].map(([key, label, value]) => (
                    <label key={key}>
                        {label}
                        <Input
                            name={String(key)}
                            defaultValue={value}
                            inputMode={key === 'name' ? 'text' : key === 'limit' ? 'decimal' : 'numeric'}
                            aria-invalid={Boolean(errors[String(key)])}
                            aria-describedby={errors[String(key)] ? 'card-error-' + key : undefined}
                        />
                        {errors[String(key)] && (
                            <small id={'card-error-' + key} role="alert">
                                {errors[String(key)]}
                            </small>
                        )}
                    </label>
                ))}
                <p>
                    Se o dia não existir no mês, será utilizado o último dia válido. O limite vazio significa não
                    informado.
                </p>
                <p role="alert">{errors.form}</p>
                <FormFeedback message={confirmation.message} />
                <Button type="submit" disabled={busy}>
                    {busy ? 'Salvando…' : card ? 'Salvar alterações' : 'Cadastrar cartão'}
                </Button>
            </form>
        </dialog>
    );
}
