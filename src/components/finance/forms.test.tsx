// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { ExpenseForm } from './forms';
import { currentDate } from '@/lib/local-date';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('@/app/(app)/incomes/actions', () => ({ createIncomeAction: vi.fn(), updateIncomeAction: vi.fn() }));
vi.mock('@/app/(app)/expenses/actions', () => ({ createExpenseAction: vi.fn(), updateExpenseAction: vi.fn() }));
vi.mock('next/navigation', () => ({
    useRouter: () => ({ refresh }),
    useSearchParams: () => new URLSearchParams(),
}));

afterEach(() => {
    cleanup();
    refresh.mockReset();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('finance forms', () => {
    it('shows all expense fields with one installment selected by default', () => {
        render(<ExpenseForm />);

        expect(screen.getByLabelText('Descrição')).toBeTruthy();
        expect(screen.getByLabelText('Valor (R$)')).toBeTruthy();
        expect(screen.getByLabelText('Forma de pagamento')).toBeTruthy();
        expect(screen.getByLabelText('Tipo')).toBeTruthy();
        expect((screen.getByLabelText('Data') as HTMLInputElement).value).toBe(
            currentDate().split('-').reverse().join('/'),
        );
        expect((screen.getByLabelText('Parcelas') as HTMLInputElement).value).toBe('1');
    });
});
