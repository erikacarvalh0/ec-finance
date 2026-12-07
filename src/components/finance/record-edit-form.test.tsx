// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { RecordEditForm } from './record-edit-form';
import { EndRecurrenceForm } from './end-recurrence-form';
import { LiveListProvider } from '@/components/live-list';
import { IncomeHistoryTable } from '@/components/IncomeHistory/table';

const { updateIncomeAction } = vi.hoisted(() => ({ updateIncomeAction: vi.fn() }));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams('type=OTHER'),
}));
vi.mock('@/app/(app)/incomes/actions', () => ({ updateIncomeAction }));
vi.mock('@/components/IncomeActions', () => ({ IncomeActions: () => null }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

describe('finance editing interface', () => {
    it('allows opening an editable expense with its previous values', async () => {
        const user = userEvent.setup();

        render(
            <RecordEditForm
                record={{
                    kind: 'expense',
                    id: 'expense-a',
                    description: 'Internet',
                    amountInCents: '9900',
                    type: 'FIXED',
                    paymentMethod: 'PIX',
                    date: '2026-11-15',
                    installments: 1,
                    endsOn: '',
                }}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Editar' }));

        expect((screen.getByLabelText('Descrição') as HTMLInputElement).value).toBe('Internet');
        expect((screen.getByLabelText('Valor (R$)') as HTMLInputElement).value).toBe('99.00');
        expect(screen.getByLabelText('Encerrar recorrência em')).toBeTruthy();
    });

    it('keeps income date and description visible and requires them for recurring income', async () => {
        const user = userEvent.setup();

        render(
            <RecordEditForm
                record={{
                    kind: 'income',
                    id: 'income-a',
                    amountInCents: '40000',
                    type: 'OTHER',
                    responsible: '',
                    description: '',
                    date: '',
                    endsOn: '',
                }}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Editar' }));
        expect(screen.getByLabelText('Data')).toBeTruthy();
        expect(screen.getByLabelText('Descrição')).toBeTruthy();
        expect(screen.queryByLabelText('Responsável')).toBeNull();
        await chooseOption(user, screen.getByLabelText('Tipo'), 'Recorrente');

        expect((screen.getByLabelText('Responsável') as HTMLInputElement).required).toBe(false);
        expect((screen.getByLabelText('Data') as HTMLInputElement).required).toBe(true);
        expect((screen.getByLabelText('Descrição') as HTMLInputElement).required).toBe(true);
    });

    it('shows an invalid amount as feedback without calling the API', async () => {
        const user = userEvent.setup();
        const mockedFetch = vi.fn();
        vi.stubGlobal('fetch', mockedFetch);

        render(
            <RecordEditForm
                record={{
                    kind: 'income',
                    id: 'income-a',
                    amountInCents: '40000',
                    type: 'OTHER',
                    responsible: '',
                    description: '',
                    date: '',
                    endsOn: '',
                }}
            />,
        );

        await user.click(screen.getByRole('button', { name: 'Editar' }));
        const amount = screen.getByLabelText('Valor (R$)');
        await user.clear(amount);
        await user.type(amount, '12,345');
        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

        expect(await screen.findByText('Informe um valor monetário válido.')).toBeTruthy();
        expect(mockedFetch).not.toHaveBeenCalled();
        expect(updateIncomeAction).not.toHaveBeenCalled();
    });

    it('saves an income edit and replaces its row in the history right away', async () => {
        const user = userEvent.setup();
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
                <RecordEditForm
                    record={{
                        kind: 'income',
                        id: 'income-a',
                        amountInCents: '40000',
                        type: 'OTHER',
                        responsible: '',
                        description: '',
                        date: '',
                        endsOn: '',
                    }}
                />
            </LiveListProvider>,
        );
        expect(screen.getByRole('row', { name: /Projeto/ })).toBeTruthy();

        await user.click(screen.getByRole('button', { name: 'Editar' }));
        await user.click(screen.getByRole('button', { name: 'Salvar alterações' }));

        expect(await screen.findByText('Alterações salvas.')).toBeTruthy();
        expect(updateIncomeAction).toHaveBeenCalledWith(
            'income-a',
            { type: 'OTHER', amountInCents: '40000', categoryId: null },
            'type=OTHER',
        );
        expect(screen.getByRole('row', { name: /Projeto revisado/ })).toBeTruthy();
        expect(screen.getAllByRole('row')).toHaveLength(2);
        expect(screen.queryByRole('button', { name: 'Salvar alterações' })).toBeNull();
    });

    it('ends a recurring expense through the dedicated endpoint', async () => {
        const user = userEvent.setup();
        const mockedFetch = vi.fn().mockResolvedValue({ ok: true });
        vi.stubGlobal('fetch', mockedFetch);

        render(<EndRecurrenceForm kind="expense" id="expense-a" currentDate="2027-01-31" />);

        await user.click(screen.getByRole('button', { name: 'Encerrar' }));

        await waitFor(() => {
            expect(mockedFetch).toHaveBeenCalledWith(
                '/api/recurrences/expense/expense-a/end',
                expect.objectContaining({
                    method: 'PATCH',
                    body: JSON.stringify({ endsOn: '2027-01-31' }),
                }),
            );
        });
    });
});
