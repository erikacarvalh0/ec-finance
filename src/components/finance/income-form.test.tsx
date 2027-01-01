// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { LiveListProvider } from '@/components/live-list';
import { IncomeHistoryTable } from '@/components/IncomeHistory/table';
import { IncomeForm, type IncomeRecord } from './income-form';
import { currentDate } from '@/lib/local-date';

const { createIncomeAction, updateIncomeAction, refresh } = vi.hoisted(() => ({
    createIncomeAction: vi.fn(),
    updateIncomeAction: vi.fn(),
    refresh: vi.fn(),
}));
vi.mock('@/app/(app)/incomes/actions', () => ({ createIncomeAction, updateIncomeAction }));
vi.mock('@/components/IncomeActions', () => ({ IncomeActions: () => null }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
    useSearchParams: () => new URLSearchParams('type=OTHER'),
}));

afterEach(() => {
    cleanup();
    createIncomeAction.mockReset();
    updateIncomeAction.mockReset();
    refresh.mockReset();
});

const categories = [{ id: 'category-a', name: 'Freelance' }];
const record: IncomeRecord = {
    kind: 'income',
    id: 'income-a',
    amountInCents: '40000',
    type: 'OTHER',
    responsible: '',
    description: 'Projeto',
    date: '2026-11-15',
    endsOn: '',
};

async function fillIncome(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText('Descrição'), 'Projeto');
    await user.type(screen.getByLabelText('Valor'), '50000');
    const date = screen.getByLabelText('Data');
    await user.clear(date);
    await user.type(date, '15/11/2026');
    await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Eventual');
    await chooseOption(user, screen.getByRole('combobox', { name: 'Categoria' }), 'Freelance');
}

describe('IncomeForm', () => {
    it('masks the amount and explains the chosen type', async () => {
        const user = userEvent.setup();
        render(<IncomeForm categories={categories} />);

        expect(screen.queryByLabelText('Responsável')).toBeNull();
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Recorrente');
        expect(screen.getByText(/Se repete todos os meses, como um salário/)).toBeTruthy();
        // A new recurring income has the same fields as when editing it.
        expect(screen.getByLabelText('Responsável')).toBeTruthy();
        expect(screen.getByLabelText('Encerrar recorrência em')).toBeTruthy();
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Eventual');
        expect(screen.getByText('Acontece uma única vez.')).toBeTruthy();
        expect(screen.queryByLabelText('Responsável')).toBeNull();
        expect(screen.queryByLabelText('Encerrar recorrência em')).toBeNull();

        await user.type(screen.getByLabelText('Valor'), '123456');
        expect((screen.getByLabelText('Valor') as HTMLInputElement).value).toBe('R$ 1.234,56');
    });

    it('has no salary type: a salary is a recurring income with a category', async () => {
        const user = userEvent.setup();
        render(<IncomeForm categories={categories} />);
        await user.click(screen.getByRole('combobox', { name: 'Tipo' }));
        expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['Recorrente', 'Eventual']);
        await user.keyboard('{Escape}');
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Recorrente');
        expect(screen.getByRole('combobox', { name: 'Categoria' })).toBeTruthy();
    });

    it('creates an income through the Server Action, without a separate refresh', async () => {
        const user = userEvent.setup();
        const onSuccess = vi.fn();
        createIncomeAction.mockResolvedValue({ ok: true, data: [] });
        render(<IncomeForm categories={categories} onSuccess={onSuccess} />);

        await fillIncome(user);
        await user.click(screen.getByRole('button', { name: 'Salvar entrada' }));

        await waitFor(() =>
            expect(createIncomeAction).toHaveBeenCalledWith(
                {
                    type: 'OTHER',
                    categoryId: 'category-a',
                    amountInCents: '50000',
                    description: 'Projeto',
                    date: '2026-11-15',
                },
                'type=OTHER',
            ),
        );
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(refresh).not.toHaveBeenCalled();
    });

    it('creates a recurring income with its end date, like when editing it', async () => {
        const user = userEvent.setup();
        createIncomeAction.mockResolvedValue({ ok: true, data: [] });
        render(<IncomeForm categories={categories} />);
        await user.type(screen.getByLabelText('Descrição'), 'Aluguel recebido');
        await user.type(screen.getByLabelText('Valor'), '120000');
        const date = screen.getByLabelText('Data');
        await user.clear(date);
        await user.type(date, '05/01/2027');
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Recorrente');
        await chooseOption(user, screen.getByRole('combobox', { name: 'Categoria' }), 'Freelance');
        await user.type(screen.getByLabelText('Responsável'), 'Inquilino');
        await user.type(screen.getByLabelText('Encerrar recorrência em'), '31/12/2027');
        await user.click(screen.getByRole('button', { name: 'Salvar entrada' }));
        await waitFor(() => expect(createIncomeAction).toHaveBeenCalledTimes(1));
        expect(createIncomeAction.mock.calls[0][0]).toEqual({
            type: 'RECURRING',
            categoryId: 'category-a',
            amountInCents: '120000',
            description: 'Aluguel recebido',
            date: '2027-01-05',
            responsible: 'Inquilino',
            endsOn: '2027-12-31',
        });
    });

    it('shows the action error and keeps the dialog open', async () => {
        const user = userEvent.setup();
        const onSuccess = vi.fn();
        createIncomeAction.mockResolvedValue({ ok: false, error: 'Category not found' });
        render(<IncomeForm categories={categories} onSuccess={onSuccess} />);

        await fillIncome(user);
        await user.click(screen.getByRole('button', { name: 'Salvar entrada' }));

        expect(await screen.findByText('Category not found')).toBeTruthy();
        expect(onSuccess).not.toHaveBeenCalled();
    });

    it('edits with the current values and shows the recurring fields only for a recurring income', async () => {
        const user = userEvent.setup();
        render(<IncomeForm record={record} categories={categories} />);

        expect((screen.getByLabelText('Descrição') as HTMLInputElement).value).toBe('Projeto');
        expect((screen.getByLabelText('Valor') as HTMLInputElement).value).toBe('R$ 400,00');
        expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe('15/11/2026');
        expect(screen.queryByLabelText('Responsável')).toBeNull();

        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Recorrente');
        expect(screen.getByLabelText('Responsável')).toBeTruthy();
        expect(screen.getByLabelText('Encerrar recorrência em')).toBeTruthy();
        expect((screen.getByLabelText('Descrição') as HTMLInputElement).required).toBe(true);
    });

    it('saves an edit and replaces its row in the history right away', async () => {
        const user = userEvent.setup();
        const onSuccess = vi.fn();
        updateIncomeAction.mockResolvedValue({
            ok: true,
            data: [
                {
                    id: 'income-a',
                    date: '15/11/2026',
                    description: 'Projeto revisado',
                    type: 'Eventual',
                    category: 'Sem categoria',
                    amount: 'R$ 400,00',
                },
            ],
        });
        const server = [
            {
                id: 'income-a:2026-11',
                sourceId: 'income-a',
                month: '2026-11',
                status: 'SETTLED' as const,
                date: '15/11/2026',
                description: 'Projeto',
                type: 'Eventual',
                category: 'Sem categoria',
                amount: 'R$ 400,00',
                actions: null,
            },
        ];

        render(
            <LiveListProvider>
                <IncomeHistoryTable rows={server} />
                <IncomeForm record={record} categories={categories} onSuccess={onSuccess} />
            </LiveListProvider>,
        );

        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

        await waitFor(() =>
            expect(updateIncomeAction).toHaveBeenCalledWith(
                'income-a',
                {
                    type: 'OTHER',
                    amountInCents: '40000',
                    categoryId: null,
                    description: 'Projeto',
                    date: '2026-11-15',
                },
                'type=OTHER',
            ),
        );
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(screen.getByRole('row', { name: /Projeto revisado/ })).toBeTruthy();
        expect(screen.getAllByRole('row')).toHaveLength(2);
    });

    it('applies a new amount of a recurring income from a date on, and the rest to every month', async () => {
        const user = userEvent.setup();
        updateIncomeAction.mockResolvedValue({ ok: true, data: null });
        const salary: IncomeRecord = {
            ...record,
            type: 'RECURRING',
            description: 'Salário CLT',
            responsible: 'Empresa',
            date: '2020-01-05',
        };
        render(<IncomeForm record={salary} categories={categories} />);

        expect((screen.getByLabelText('Novo valor vale a partir de') as HTMLInputElement).value).toBe(
            currentDate().split('-').reverse().join('/'),
        );
        // Same amount: the edit applies to every month.
        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
        await waitFor(() => expect(updateIncomeAction).toHaveBeenCalledTimes(1));
        expect(updateIncomeAction.mock.calls[0][1]).not.toHaveProperty('effectiveFrom');

        const amount = screen.getByLabelText('Valor');
        await user.clear(amount);
        await user.type(amount, '50000');
        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));
        await waitFor(() => expect(updateIncomeAction).toHaveBeenCalledTimes(2));
        expect(updateIncomeAction.mock.calls[1][1]).toMatchObject({
            type: 'RECURRING',
            amountInCents: '50000',
            date: '2020-01-05',
            effectiveFrom: currentDate(),
        });
    });

    it('has no change date for a recurring income that starts this month', () => {
        render(<IncomeForm record={{ ...record, type: 'RECURRING', date: currentDate() }} categories={categories} />);
        expect(screen.queryByLabelText('Novo valor vale a partir de')).toBeNull();
    });
});
