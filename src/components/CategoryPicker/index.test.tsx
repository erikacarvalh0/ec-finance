// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ExpenseTable, type ExpenseTableRow } from '@/components/ExpenseTable';
import { LiveListProvider } from '@/components/live-list';
import { render } from '@/test/render';

const navigation = vi.hoisted(() => ({ refresh: vi.fn(), search: '' }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh: navigation.refresh }),
    useSearchParams: () => new URLSearchParams(navigation.search),
}));
afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    vi.unstubAllGlobals();
    navigation.search = '';
});

const row: ExpenseTableRow = {
    id: 'expense:e1:2026-12',
    sourceId: 'e1',
    month: '2026-12',
    chargeMonth: '2026-12',
    state: 'PENDING',
    settleable: true,
    date: '10/12/2026',
    purchaseDate: '10/12/2026',
    description: 'Luz',
    category: 'Outros',
    categoryColor: '#929BAA',
    paymentMethod: 'Pix',
    installments: '1/1',
    amount: 'R$ 160,00',
    countedInCents: '16000',
    status: 'Pendente',
    actions: null,
};
const categories = [
    { id: 'c1', name: 'Moradia', color: '#12BCE5' },
    { id: 'c2', name: 'Outros', color: '#929BAA' },
];

function setup(ok = true) {
    const fetchMock = vi.fn().mockResolvedValue({ ok });
    vi.stubGlobal('fetch', fetchMock);
    render(
        <LiveListProvider>
            <ExpenseTable rows={[row]} categories={categories} />
        </LiveListProvider>,
    );
    const user = userEvent.setup();
    const badge = () => screen.getByRole('button', { name: /^Categoria de Luz/ });
    const menu = () => screen.queryByRole('group', { name: 'Mudar categoria de Luz' });
    const pick = async (name: string) => {
        await user.click(badge());
        await user.click(within(menu()!).getByRole('button', { name }));
    };
    return { fetchMock, user, badge, menu, pick };
}

it('saves the picked category from the month of the row on, and shows it right away', async () => {
    const { fetchMock, pick } = setup();
    await pick('Moradia');
    expect(screen.getByText('Moradia')).toBeTruthy();
    expect(screen.queryByText('Outros')).toBeNull();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/expenses/bulk-category');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({
        items: [{ id: 'e1', from: { month: '2026-12', chargeMonth: '2026-12' } }],
        categoryId: 'c1',
    });
    await waitFor(() => expect(navigation.refresh).toHaveBeenCalled());
});

it('clears the category', async () => {
    const { fetchMock, pick } = setup();
    await pick('Sem categoria');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body).categoryId).toBeNull();
    expect(screen.getByText('Sem categoria')).toBeTruthy();
});

it('takes the row out of a table filtered by another category', async () => {
    navigation.search = 'categoryId=c2';
    const { pick } = setup();
    await pick('Moradia');
    expect(screen.getByText('Nenhuma despesa registrada.')).toBeTruthy();
});

it('puts the old category back and explains a failure', async () => {
    const { pick, badge } = setup(false);
    await pick('Moradia');
    expect(await screen.findByText('Não foi possível mudar a categoria. Tente de novo.')).toBeTruthy();
    expect(badge().textContent).toBe('Outros');
});

it('changes nothing for the same category, Escape or a click outside', async () => {
    const { fetchMock, user, badge, menu, pick } = setup();
    await pick('Outros');
    expect(menu()).toBeNull();
    await user.click(badge());
    expect(document.activeElement?.textContent).toBe('Outros');
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement?.textContent).toBe('Moradia');
    await user.keyboard('{Escape}');
    expect(menu()).toBeNull();
    expect(document.activeElement).toBe(badge());
    await user.click(badge());
    await user.click(document.body);
    expect(menu()).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
});
