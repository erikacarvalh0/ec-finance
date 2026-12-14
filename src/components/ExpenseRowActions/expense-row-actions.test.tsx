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
    status: 'Pendente',
    month: '2026-12',
    state: 'PENDING',
};

function setup(props: { state?: string; archived?: boolean; installments?: number } = {}) {
    const user = userEvent.setup();
    render(
        <ExpenseRowActions
            row={{ ...row, state: props.state ?? 'PENDING' }}
            expense={{ ...expense, installments: props.installments ?? 1 }}
            archived={props.archived ?? false}
            categories={[]}
            occurrences={[]}
        />,
    );
    const openMenu = () => user.click(screen.getByRole('button', { name: 'Ações de Mercado' }));
    const menuItems = async () => {
        await openMenu();
        const items = ['Ver detalhes', 'Editar despesa', 'Marcar como paga', 'Marcar como pendente']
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

    it('opens the permanent delete confirmation for archived expenses', async () => {
        await setup({ archived: true }).choose('Excluir permanentemente');
        expect(screen.getByRole('dialog', { name: 'Mercado' })).toBeTruthy();
        expect(screen.getByText('expense-delete')).toBeTruthy();
    });
});
