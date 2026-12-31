// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { ExpenseForm } from './index';

vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: vi.fn() }),
    useSearchParams: () => new URLSearchParams('month=2026-11'),
}));
vi.mock('@/app/(app)/expenses/actions', () => ({ createExpenseAction: vi.fn(), updateExpenseAction: vi.fn() }));
afterEach(cleanup);

it('shows installments only for supported payment methods and places card after date', () => {
    render(<ExpenseForm />);
    expect(screen.getByLabelText('Parcelas')).toBeTruthy();
    const payment = screen.getByLabelText('Forma de pagamento');
    fireEvent.change(payment, { target: { value: 'Débito' } });
    fireEvent.blur(payment);
    expect(screen.queryByLabelText('Parcelas')).toBeNull();
    fireEvent.change(payment, { target: { value: 'Crédito' } });
    fireEvent.blur(payment);
    expect(screen.getByLabelText('Parcelas')).toBeTruthy();
    const card = screen.getByLabelText('Cartão');
    expect(screen.getByLabelText('Data').compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

it('delegates field validation to ECDS and disables invalid submission', async () => {
    render(<ExpenseForm />);
    const amount = screen.getByLabelText('Valor') as HTMLInputElement;
    const form = amount.closest('form')!;
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    expect(form.noValidate).toBe(true);
    expect(submit.textContent).toContain('Salvar');

    const description = screen.getByLabelText('Descrição');
    fireEvent.change(description, { target: { value: 'Mercado' } });
    fireEvent.blur(description);
    // The money mask drops what is not a digit, so letters leave the field empty.
    fireEvent.change(amount, { target: { value: 'abc' } });
    fireEvent.blur(amount);
    await waitFor(() => {
        expect(amount.value).toBe('');
        expect(amount.getAttribute('aria-invalid')).toBe('true');
        const errorId = amount.getAttribute('aria-describedby');
        expect(errorId).toBeTruthy();
        expect(document.getElementById(errorId!)?.textContent).toMatch(/Campo obrigat/);
        expect(submit.disabled).toBe(true);
    });

    fireEvent.change(amount, { target: { value: '1250' } });
    fireEvent.blur(amount);
    await waitFor(() => {
        expect(amount.value).toBe('R$ 12,50');
        expect(amount.getAttribute('aria-invalid')).toBe('false');
        expect(amount.hasAttribute('aria-describedby')).toBe(false);
        expect(submit.disabled).toBe(false);
    });
});

it.each([
    [0, true],
    [4, true],
    [5, false],
    [6, false],
] as const)('sets initial accordion state for %s expenses', (count, open) => {
    const { container } = render(<ExpenseForm monthlyExpenseCount={count} />);
    expect(container.querySelector<HTMLInputElement>('input[type="checkbox"]')?.checked).toBe(open);
});

it('adds the new expense to the history table from the action result, with no page re-render', async () => {
    const { createExpenseAction } = await import('@/app/(app)/expenses/actions');
    const { ExpenseTable } = await import('@/components/ExpenseTable');
    const { LiveListProvider } = await import('@/components/live-list');
    vi.mocked(createExpenseAction).mockResolvedValue({
        ok: true,
        data: [
            {
                id: 'expense-new:2026-11',
                date: '30/11/2026',
                purchaseDate: '30/11/2026',
                description: 'Mercado ao vivo',
                category: 'Sem categoria',
                paymentMethod: 'Pix',
                installments: '1/1',
                amount: 'R$ 12,50',
                countedInCents: '1000',
                status: 'Pendente',
            },
        ],
    });
    // Server rows never change here: only the action result can make the row appear.
    render(
        <LiveListProvider>
            <ExpenseForm />
            <ExpenseTable rows={[]} />
        </LiveListProvider>,
    );
    expect(screen.getByText('Nenhuma despesa registrada.')).toBeTruthy();

    const description = screen.getByLabelText('Descrição');
    const amount = screen.getByLabelText('Valor');
    fireEvent.change(description, { target: { value: 'Mercado ao vivo' } });
    fireEvent.blur(description);
    fireEvent.change(amount, { target: { value: '12,50' } });
    fireEvent.blur(amount);
    const submit = amount.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);

    await waitFor(() => expect(screen.getByRole('row', { name: /Mercado ao vivo/ })).toBeTruthy());
    // The action returns plain data: the actions cell waits for the server render.
    expect(screen.getByLabelText('Ações disponíveis em instantes')).toBeTruthy();
    expect(createExpenseAction).toHaveBeenCalledWith(
        expect.objectContaining({ description: 'Mercado ao vivo', amountInCents: '1250' }),
        'month=2026-11',
    );
});

it('replaces the row of an edited expense that continues as a new one, with no page re-render', async () => {
    const { updateExpenseAction } = await import('@/app/(app)/expenses/actions');
    const { ExpenseTable } = await import('@/components/ExpenseTable');
    const { LiveListProvider } = await import('@/components/live-list');
    const row = {
        date: '30/12/2026',
        purchaseDate: '30/12/2026',
        description: 'Luz',
        category: 'Sem categoria',
        paymentMethod: 'Pix',
        installments: '1/1',
        amount: 'R$ 160,00',
        countedInCents: '16000',
        status: 'Paga',
    };
    const other = { ...row, id: 'expense:e10:2026-12', description: 'Aluguel', actions: null };
    vi.mocked(updateExpenseAction).mockResolvedValue({
        ok: true,
        data: [{ ...row, id: 'expense:e2:2026-12', paymentMethod: 'Débito automático' }],
    });
    render(
        <LiveListProvider>
            <ExpenseForm
                record={{
                    id: 'e1',
                    description: 'Luz',
                    amountInCents: '16000',
                    type: 'FIXED',
                    paymentMethod: 'PIX',
                    date: '2026-12-30',
                    firstDueDate: '2026-10-30',
                    installments: 1,
                    endsOn: '',
                    categoryId: '',
                }}
                onSuccess={() => {}}
            />
            <ExpenseTable rows={[{ ...row, id: 'expense:e1:2026-12', actions: null }, other]} />
        </LiveListProvider>,
    );
    const description = screen.getByLabelText('Descrição');
    fireEvent.change(description, { target: { value: 'Luz ' } });
    fireEvent.blur(description);
    const submit = description.closest('form')!.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    await waitFor(() => expect(submit.disabled).toBe(false));
    fireEvent.click(submit);

    await waitFor(() => expect(screen.getByRole('row', { name: /Débito automático/ })).toBeTruthy());
    expect(screen.getAllByRole('row', { name: /Luz/ })).toHaveLength(1);
    expect(screen.getByRole('row', { name: /Aluguel/ })).toBeTruthy();
});
