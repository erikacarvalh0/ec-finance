'use client';

import { useRouter } from 'next/navigation';
import { Input } from '@erikacarvalho/react/Input';
import { MoneyInput } from '@/components/form-kit/money-input';
import { FormDialog, fieldText, type FormValues } from '@/components/form-kit/form-dialog';
import { usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { refreshServerData } from '@/components/server-render/watchdog';
import { formatMonth } from '@/lib/format';
import { parseReaisToCents } from '@/lib/money';
import { sendJson } from '@/lib/send-json';

/** Row of the budget table (see BudgetOverview). */
export type BudgetRow = {
    id: string;
    order?: string;
    name: string;
    spent: string;
    limit: string | null;
    simulated: string | null;
};

type Saved = { onClose: () => void; onSaved: (message: string) => void };

function validateName(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    if (value.trim().length > 100) return 'Use até 100 caracteres.';
}

function validateLimit(value: string) {
    if (!value.trim()) return 'Campo obrigatório';
    const cents = parseReaisToCents(value);
    if (cents === null || cents <= BigInt(0)) return 'Informe um limite maior que zero.';
}

function validateOptionalLimit(value: string) {
    if (!value.trim()) return;
    return validateLimit(value);
}

/** "Nova categoria": shown in the budget table right away, sorted by name like the page. */
export function NewCategoryDialog({ onClose, onSaved }: Saved) {
    const router = useRouter();
    const push = usePushLiveItems<BudgetRow>(LIVE_LISTS.budgetCategories);

    async function submit(values: FormValues) {
        const response = await sendJson('/api/categories', {
            body: { name: fieldText(values, 'name') },
            errorMessage: 'Não foi possível cadastrar a categoria.',
        });
        const created = (await response.json().catch(() => null)) as {
            category?: { id: string; name: string };
        } | null;
        if (created?.category)
            push([
                {
                    id: created.category.id,
                    order: created.category.name,
                    name: created.category.name,
                    spent: '0',
                    limit: null,
                    simulated: null,
                },
            ]);
        onSaved('Categoria criada.');
        // Shown above already; the refresh brings the server's rows (and every other list of categories).
        refreshServerData(router);
    }

    return (
        <FormDialog
            title="Nova categoria"
            intro="A categoria vale para as despesas e aparece no orçamento de todos os meses."
            submitLabel="Criar categoria"
            columns="one"
            onClose={onClose}
            onSubmit={submit}
        >
            <Input name="name" label="Nome da categoria" isRequired validate={validateName} />
        </FormDialog>
    );
}

/** "Definir limite" / "Editar limite" of one category in the month. */
export function BudgetLimitDialog({ row, period, onClose, onSaved }: Saved & { row: BudgetRow; period: string }) {
    const router = useRouter();

    async function submit(values: FormValues) {
        await sendJson('/api/budgets', {
            method: 'PUT',
            body: {
                categoryId: row.id,
                period,
                limitInCents: parseReaisToCents(fieldText(values, 'limit'))?.toString() ?? '',
            },
            errorMessage: 'Não foi possível atualizar o limite.',
        });
        onSaved('Limite atualizado.');
        refreshServerData(router);
    }

    return (
        <FormDialog
            title={row.limit === null ? 'Definir limite' : 'Editar limite'}
            intro={`Quanto você quer gastar em ${row.name} em ${formatMonth(period)}.`}
            submitLabel="Salvar limite"
            columns="one"
            onClose={onClose}
            onSubmit={submit}
        >
            <MoneyInput name="limit" label="Limite mensal" defaultValueInCents={row.limit} validate={validateLimit} />
        </FormDialog>
    );
}

/** "Definir orçamento": every category's limit for the month at once. */
export function BulkBudgetDialog({
    rows,
    period,
    onClose,
    onSaved,
}: Saved & { rows: readonly BudgetRow[]; period: string }) {
    const router = useRouter();

    async function submit(values: FormValues) {
        const limits = rows.flatMap((row) => {
            const cents = parseReaisToCents(fieldText(values, row.id));
            return cents && cents > BigInt(0) ? [{ categoryId: row.id, limitInCents: cents.toString() }] : [];
        });
        if (!limits.length) throw new Error('Informe pelo menos um limite.');
        await sendJson('/api/budgets', {
            body: { period, limits },
            errorMessage: 'Não foi possível salvar os limites.',
            preferApiError: false,
        });
        onSaved('Orçamento atualizado.');
        refreshServerData(router);
    }

    return (
        <FormDialog
            title="Definir orçamento"
            intro={`Limites de ${formatMonth(period)}. Campos vazios mantêm o limite atual.`}
            submitLabel="Salvar orçamento"
            onClose={onClose}
            onSubmit={submit}
        >
            {rows.map((row) => (
                <MoneyInput
                    key={row.id}
                    name={row.id}
                    label={row.name}
                    isRequired={false}
                    defaultValueInCents={row.limit}
                    validate={validateOptionalLimit}
                />
            ))}
        </FormDialog>
    );
}
