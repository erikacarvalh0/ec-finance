// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { chooseOption } from '@/test/select';
import { InvestmentCashflowForm } from './investment-cashflow-form';

const actions = vi.hoisted(() => ({ addInvestmentCashflowAction: vi.fn() }));
vi.mock('@/app/(app)/investments/[id]/actions', () => actions);
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('@/lib/local-date', () => ({ currentDate: () => '2026-12-07' }));

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

function Page() {
    return (
        <LiveListProvider>
            <InvestmentCashflowForm investmentId="inv1" />
            <ul>
                <LiveRows liveKey={LIVE_LISTS.investmentCashflows('inv1')} rows={[]} />
            </ul>
        </LiveListProvider>
    );
}

describe('InvestmentCashflowForm', () => {
    it('records a redemption dated today by default and lists it right away', async () => {
        const user = userEvent.setup();
        actions.addInvestmentCashflowAction.mockResolvedValue({
            ok: true,
            data: [
                {
                    id: 'cf1',
                    type: 'WITHDRAWAL',
                    amountInCents: BigInt(9990),
                    occurredAt: new Date('2026-12-07T12:00:00Z'),
                },
            ],
        });
        render(<Page />);

        await chooseOption(user, screen.getByRole('combobox', { name: 'Movimento' }), 'Resgate');
        await user.type(screen.getByLabelText('Valor (R$)'), '99,90');
        await user.click(screen.getByRole('button', { name: 'Registrar movimento' }));

        expect(await screen.findByText('Movimento registrado.')).toBeTruthy();
        expect(actions.addInvestmentCashflowAction).toHaveBeenCalledWith('inv1', {
            type: 'WITHDRAWAL',
            amountInCents: '9990',
            occurredAt: '2026-12-07',
        });
        expect(screen.getByRole('listitem').textContent).toMatch(/Resgate: R\$\s99,90/);
    });

    it('rejects a zero amount and reports failed actions', async () => {
        const user = userEvent.setup();
        render(<Page />);
        await user.type(screen.getByLabelText('Valor (R$)'), '0');
        await user.click(screen.getByRole('button', { name: 'Registrar movimento' }));
        expect(await screen.findByText('Informe um valor maior que zero.')).toBeTruthy();
        expect(actions.addInvestmentCashflowAction).not.toHaveBeenCalled();

        actions.addInvestmentCashflowAction.mockResolvedValue({ ok: false });
        await user.clear(screen.getByLabelText('Valor (R$)'));
        await user.type(screen.getByLabelText('Valor (R$)'), '10');
        await user.click(screen.getByRole('button', { name: 'Registrar movimento' }));
        expect(await screen.findByText('Não foi possível registrar o movimento.')).toBeTruthy();
    });
});
