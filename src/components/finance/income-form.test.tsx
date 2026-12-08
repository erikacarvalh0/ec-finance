// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { LiveListProvider } from '@/components/live-list';
import { IncomeHistoryTable } from '@/components/IncomeHistory/table';
import { IncomeForm, type IncomeRecord } from './income-form';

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
    await user.type(screen.getByLabelText('Valor (R$)'), '50000');
    const date = screen.getByLabelText('Data da entrada');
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
        expect(screen.getByText('Se repete todos os meses.')).toBeTruthy();
        expect(screen.queryByLabelText('Responsável')).toBeNull();
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Eventual');
        expect(screen.getByText('Acontece uma única vez.')).toBeTruthy();

        await user.type(screen.getByLabelText('Valor (R$)'), '123456');
        expect((screen.getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('1.234,56');
    });

    it('hides the category for a salary', async () => {
        const user = userEvent.setup();
        render(<IncomeForm categories={categories} />);
        expect(screen.getByRole('combobox', { name: 'Categoria' })).toBeTruthy();
        await chooseOption(user, screen.getByRole('combobox', { name: 'Tipo' }), 'Salário');
        expect(screen.queryByRole('combobox', { name: /Categoria/ })).toBeNull();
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
        expect((screen.getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('400,00');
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
                id: 'income-a',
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
});
