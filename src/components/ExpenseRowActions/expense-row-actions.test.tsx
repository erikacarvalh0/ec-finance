// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExpenseRowActions } from '.';

// The dialogs' contents have their own tests; here we only check which one opens.
vi.mock('@/components/ExpenseForm', () => ({ ExpenseForm: () => <p>expense-form</p> }));
vi.mock('@/components/ExpenseDetails', () => ({ ExpenseDetails: () => <p>expense-details</p> }));
vi.mock('@/components/ExpensePayment', () => ({
    ExpensePayment: ({ paid, month }: { paid: boolean; month: string }) => (
        <p>
            expense-payment paid={String(paid)} month={month}
        </p>
    ),
}));
vi.mock('@/components/ExpenseSkipMonth', () => ({
    ExpenseSkipMonth: ({ skipped, month }: { skipped: boolean; month: string }) => (
        <p>
            expense-skip-month skipped={String(skipped)} month={month}
        </p>
    ),
}));
vi.mock('@/components/ExpenseInstallments', () => ({ ExpenseInstallments: () => <p>expense-installments</p> }));
vi.mock('@/components/ExpenseDelete', () => ({ ExpenseDelete: () => <p>expense-delete</p> }));
vi.mock('@/components/finance/expense-archive-button', () => ({
    ExpenseArchiveButton: ({ archived }: { archived: boolean }) => <p>archive-button archived={String(archived)}</p>,
}));

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
        this.setAttribute('open', '');
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
        this.removeAttribute('open');
    };
});
afterEach(cleanup);

const expense = {
    id: 'e1',
    description: 'Mercado',
    amountInCents: '15050',
    type: 'VARIABLE' as const,
    paymentMethod: 'PIX',
    date: '2026-12-05',
    firstDueDate: '2026-12-05',
    installments: 1,
    endsOn: '',
    categoryId: 'c1',
};
const row = {
    id: 'e1',
    date: '05/12/2026',
    purchaseDate: '05/12/2026',
    description: 'Mercado',
    category: 'Alimentação',
    paymentMethod: 'PIX',
    installments: '1',
    amount: 'R$ 150,50',
    countedInCents: '1000',
    status: 'Pendente',
    month: '2026-12',
    state: 'PENDING',
};

type SetupProps = {
    state?: string;
    archived?: boolean;
    installments?: number;
    type?: 'FIXED' | 'VARIABLE';
    settleable?: boolean;
    imported?: boolean;
    paymentMethod?: string;
};

function setup(props: SetupProps = {}) {
    const user = userEvent.setup();
    render(
        <ExpenseRowActions
            row={{ ...row, state: props.state ?? 'PENDING' }}
            expense={{
                ...expense,
                installments: props.installments ?? 1,
                type: props.type ?? 'VARIABLE',
                imported: props.imported,
                paymentMethod: props.paymentMethod ?? expense.paymentMethod,
            }}
            settleable={props.settleable}
            archived={props.archived ?? false}
            categories={[]}
            occurrences={[]}
        />,
    );
    const openMenu = () => user.click(screen.getByRole('button', { name: 'Ações de Mercado' }));
    const menuItems = async () => {
        await openMenu();
        const items = ['Ver detalhes', 'Editar despesa', 'Marcar como paga', 'Marcar como pendente']
            .concat(['Remover deste mês', 'Restaurar neste mês'])
            .concat(['Visualizar parcelas', 'Arquivar despesa', 'Restaurar despesa', 'Excluir permanentemente'])
            .filter((name) => screen.queryByRole('button', { name }));
        await openMenu();
        return items;
    };
    const choose = async (name: string) => {
        await openMenu();
        await user.click(screen.getByRole('button', { name }));
    };
    return { menuItems, choose };
}

describe('ExpenseRowActions', () => {
    it('offers pay for a pending expense and reopen for a paid one', async () => {
        expect(await setup().menuItems()).toEqual([
            'Ver detalhes',
            'Editar despesa',
            'Marcar como paga',
            'Arquivar despesa',
        ]);
        cleanup();
        expect(await setup({ state: 'SETTLED' }).menuItems()).toEqual([
            'Ver detalhes',
            'Editar despesa',
            'Marcar como pendente',
            'Arquivar despesa',
        ]);
    });

    it('offers only details, restore and delete for an archived expense, plus installments when it has them', async () => {
        expect(await setup({ archived: true, installments: 3 }).menuItems()).toEqual([
            'Ver detalhes',
            'Visualizar parcelas',
            'Restaurar despesa',
            'Excluir permanentemente',
        ]);
    });

    it('asks before marking as paid, for the row month', async () => {
        await setup().choose('Marcar como paga');
        expect(screen.getByRole('dialog', { name: 'Marcar Mercado de R$ 150,50 como paga?' })).toBeTruthy();
        expect(screen.getByText('expense-payment paid=false month=2026-12')).toBeTruthy();
    });

    it('asks before reopening a paid expense', async () => {
        await setup({ state: 'SETTLED' }).choose('Marcar como pendente');
        expect(screen.getByRole('dialog', { name: 'Marcar Mercado de R$ 150,50 como pendente?' })).toBeTruthy();
        expect(screen.getByText('expense-payment paid=true month=2026-12')).toBeTruthy();
    });

    it.each([
        ['Ver detalhes', 'Detalhes da despesa', 'expense-details'],
        ['Editar despesa', 'Editar despesa', 'expense-form'],
        ['Arquivar despesa', 'Deseja arquivar Mercado?', 'archive-button archived=false'],
    ])('"%s" opens the "%s" dialog', async (item, title, content) => {
        await setup().choose(item);
        expect(screen.getByRole('dialog', { name: title })).toBeTruthy();
        expect(screen.getByText(content)).toBeTruthy();
    });

    it('offers to remove a pending recurring expense from the month, and to restore it once removed', async () => {
        expect(await setup({ type: 'FIXED' }).menuItems()).toContain('Remover deste mês');
        cleanup();
        expect(await setup({ type: 'FIXED', state: 'CANCELED' }).menuItems()).toEqual([
            'Ver detalhes',
            'Editar despesa',
            'Restaurar neste mês',
            'Arquivar despesa',
        ]);
    });

    it.each<[string, SetupProps]>([
        ['paid', { type: 'FIXED', state: 'SETTLED' }],
        ['paid with a card invoice', { type: 'FIXED', settleable: false }],
        ['in installments', { type: 'FIXED', installments: 3 }],
        ['imported', { type: 'FIXED', imported: true }],
        ['archived', { type: 'FIXED', archived: true }],
        ['not recurring', { type: 'VARIABLE' }],
    ])('does not offer to remove from the month an expense that is %s', async (_, props) => {
        expect(await setup(props).menuItems()).not.toContain('Remover deste mês');
    });

    it.each([
        ['Remover deste mês', 'PENDING', 'Remover Mercado de dezembro de 2026?', 'false'],
        ['Restaurar neste mês', 'CANCELED', 'Restaurar Mercado em dezembro de 2026?', 'true'],
    ])('"%s" asks first, naming the month', async (item, state, title, skipped) => {
        await setup({ type: 'FIXED', state }).choose(item);
        expect(screen.getByRole('dialog', { name: title })).toBeTruthy();
        expect(screen.getByText(`expense-skip-month skipped=${skipped} month=2026-12`)).toBeTruthy();
    });

    it('opens the permanent delete confirmation for archived expenses', async () => {
        await setup({ archived: true }).choose('Excluir permanentemente');
        expect(screen.getByRole('dialog', { name: 'Mercado' })).toBeTruthy();
        expect(screen.getByText('expense-delete')).toBeTruthy();
    });

    it('offers to remove from the month an automatic debit already paid on its own', async () => {
        const items = await setup({ type: 'FIXED', state: 'SETTLED', paymentMethod: 'AUTOMATIC_DEBIT' }).menuItems();
        expect(items).toContain('Remover deste mês');
    });
});
