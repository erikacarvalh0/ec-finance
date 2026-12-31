// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { chooseOption } from '@/test/select';
import { IncomeSettleForm, settleMonths } from './income-settle-form';
import type { IncomeRecord } from './income-form';

const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
vi.mock('@/lib/local-date', async (original) => ({
    ...(await original<typeof import('@/lib/local-date')>()),
    currentMonth: () => '2026-12',
}));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const salary: IncomeRecord = {
    kind: 'income',
    id: 'income/a',
    amountInCents: '480000',
    type: 'RECURRING',
    responsible: '',
    description: 'Salário',
    date: '2026-10-05',
    endsOn: '',
};

describe('settleMonths', () => {
    it('lists the months a salary occurs in, up to next month', () => {
        expect(settleMonths(salary, '2026-12')).toEqual(['2027-01', '2026-12', '2026-11', '2026-10']);
    });

    it('gives an eventual income its own month only', () => {
        expect(settleMonths({ ...salary, type: 'OTHER', date: '2026-11-20' }, '2026-12')).toEqual(['2026-11']);
    });

    it('includes the month on screen, however old', () => {
        const old = { ...salary, date: '2024-03-05', month: '2024-05' };
        expect(settleMonths(old, '2026-12')).toContain('2024-05');
        expect(settleMonths(old, '2026-12')).not.toContain('2024-04');
    });

    it('stops at the end of a recurrence', () => {
        expect(settleMonths({ ...salary, endsOn: '2026-11-30' }, '2026-12')).toEqual(['2026-11', '2026-10']);
    });
});

describe('IncomeSettleForm', () => {
    it('records the amount actually received in the current month', async () => {
        const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetch);
        const onSuccess = vi.fn();
        const user = userEvent.setup();
        render(<IncomeSettleForm record={salary} onSuccess={onSuccess} />);

        const amount = screen.getByLabelText('Valor recebido');
        await user.clear(amount);
        await user.type(amount, '482000');
        await user.click(screen.getByRole('button', { name: 'Salvar' }));

        await waitFor(() => expect(onSuccess).toHaveBeenCalled());
        const [url, init] = fetch.mock.calls[0];
        expect(url).toBe('/api/forecast/income/income%2Fa');
        expect(init.method).toBe('PATCH');
        expect(JSON.parse(init.body)).toEqual({ month: '2026-12', status: 'SETTLED', actualAmountInCents: '482000' });
    });

    it('marks it as not received without an amount', async () => {
        const fetch = vi.fn().mockResolvedValue(new Response('{}', { status: 200 }));
        vi.stubGlobal('fetch', fetch);
        const user = userEvent.setup();
        render(<IncomeSettleForm record={salary} />);

        await chooseOption(user, screen.getByRole('combobox', { name: 'Situação' }), 'Não recebida');
        expect(screen.queryByLabelText('Valor recebido')).toBeNull();
        expect(screen.getByText('A entrada deixa de contar nos totais deste mês.')).toBeTruthy();
        await user.click(screen.getByRole('button', { name: 'Salvar' }));

        await waitFor(() => expect(fetch).toHaveBeenCalled());
        expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ month: '2026-12', status: 'CANCELED' });
    });
});
