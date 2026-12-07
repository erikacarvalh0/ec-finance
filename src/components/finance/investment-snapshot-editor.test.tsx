// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LiveListProvider, LiveRows } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';
import { InvestmentSnapshotEditor } from './investment-snapshot-editor';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

const snapshot = { id: 'snap-a', amountInCents: '50000', recordedAt: '2026-01-10' };

function Page() {
    // Server items never change here: only the editor can update the list.
    return (
        <LiveListProvider>
            <ul>
                <LiveRows
                    liveKey={LIVE_LISTS.investmentSnapshots('inv-a')}
                    rows={[
                        {
                            id: 'snap-a',
                            node: (
                                <li>
                                    <InvestmentSnapshotEditor investmentId="inv-a" snapshot={snapshot} />
                                </li>
                            ),
                        },
                    ]}
                />
            </ul>
        </LiveListProvider>
    );
}

describe('investment snapshot editor', () => {
    it('shows a correction right away', async () => {
        const user = userEvent.setup();
        vi.stubGlobal(
            'fetch',
            vi.fn().mockResolvedValue({
                ok: true,
                json: async () => ({
                    snapshot: { id: 'snap-a', amountInCents: '61234', recordedAt: '2026-01-15' },
                }),
            }),
        );
        render(<Page />);
        expect(screen.getByRole('listitem').textContent).toMatch(/10\/01\/2026 — R\$\s500,00/);

        await user.click(screen.getByRole('button', { name: 'Corrigir' }));
        await user.click(screen.getByRole('button', { name: 'Salvar correção' }));

        expect(await screen.findByText('Atualização corrigida.')).toBeTruthy();
        expect(screen.getByRole('listitem').textContent).toMatch(/15\/01\/2026 — R\$\s612,34/);
    });

    it('removes a deleted valuation from the list right away', async () => {
        const user = userEvent.setup();
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) }));
        vi.stubGlobal('confirm', () => true);
        render(<Page />);

        await user.click(screen.getByRole('button', { name: 'Excluir' }));

        await vi.waitFor(() => expect(screen.queryAllByRole('listitem')).toHaveLength(0));
    });
});
