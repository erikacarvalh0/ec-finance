// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildOnboardingSteps } from '@/modules/onboarding/steps';
import { ONBOARDING_DWELL_MS, OnboardingChecklist } from '.';
import { LiveListProvider, usePushLiveItems } from '@/components/live-list';
import { LIVE_LISTS } from '@/components/live-list/keys';

const pathname = vi.hoisted(() => ({ value: '/expenses' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.useRealTimers();
    pathname.value = '/expenses';
});

const facts = { categoriesSeen: true, cardsSeen: false, overviewSeen: false, hasIncome: false, hasExpense: false };
const respond = (steps: unknown) => vi.fn().mockResolvedValue({ ok: true, json: async () => ({ steps }) } as Response);

describe('onboarding checklist', () => {
    it('says how many steps are left and opens to the links', async () => {
        const steps = buildOnboardingSteps(facts);
        vi.stubGlobal('fetch', respond(steps));
        render(<OnboardingChecklist initialSteps={steps} />);

        await userEvent.click(screen.getByText('Você está a 4 passos de organizar sua vida financeira'));
        expect(screen.getByText('1 de 5 concluídas')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Cadastrar cartão' }).getAttribute('href')).toBe('/cards');
        expect(screen.getByRole('link', { name: 'Acompanhar seu saldo' }).getAttribute('href')).toBe('/');
        expect(screen.getByText('(concluída)').previousSibling?.textContent).toBe('Cadastrar categorias');
        expect(screen.queryByText(/Conclua as etapas/)).toBeNull();
    });

    it('tells the server which page was opened, and goes away when the server says it is done', async () => {
        const fetchMock = respond(null);
        vi.stubGlobal('fetch', fetchMock);
        render(<OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />);

        await waitFor(() =>
            expect(fetchMock).toHaveBeenCalledWith(
                '/api/onboarding',
                expect.objectContaining({ method: 'POST', body: JSON.stringify({ pathname: '/expenses' }) }),
            ),
        );
        await waitFor(() => expect(screen.queryByRole('group')).toBeNull());
        expect(screen.queryByText(/de organizar sua vida financeira/)).toBeNull();
    });

    it('renders nothing and calls nothing for a user who is done', () => {
        const fetchMock = vi.fn();
        vi.stubGlobal('fetch', fetchMock);
        const { container } = render(<OnboardingChecklist initialSteps={null} />);
        expect(container.innerHTML).toBe('');
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('counts the categories and cards pages only after 2s there', async () => {
        vi.useFakeTimers();
        const fetchMock = respond(buildOnboardingSteps(facts));
        vi.stubGlobal('fetch', fetchMock);
        pathname.value = '/cards';
        const { unmount } = render(<OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />);

        await act(() => vi.advanceTimersByTimeAsync(ONBOARDING_DWELL_MS - 1));
        expect(fetchMock).not.toHaveBeenCalled();
        await act(() => vi.advanceTimersByTimeAsync(1));
        expect(fetchMock).toHaveBeenCalledWith(
            '/api/onboarding',
            expect.objectContaining({ body: JSON.stringify({ pathname: '/cards' }) }),
        );
        unmount();
    });

    it('does not count the page when the user leaves before 2s', async () => {
        vi.useFakeTimers();
        const fetchMock = respond(buildOnboardingSteps(facts));
        vi.stubGlobal('fetch', fetchMock);
        pathname.value = '/settings';
        const { unmount } = render(<OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />);

        await act(() => vi.advanceTimersByTimeAsync(1000));
        unmount();
        await vi.advanceTimersByTimeAsync(ONBOARDING_DWELL_MS);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('marks the income step on screen as soon as an income is added, before the page refreshes', async () => {
        const fetchMock = vi.fn().mockReturnValue(new Promise(() => {}));
        vi.stubGlobal('fetch', fetchMock);
        function AddIncome() {
            const push = usePushLiveItems(LIVE_LISTS.incomes);
            return (
                <button type="button" onClick={() => push([{ id: 'i1' }])}>
                    Salvar entrada
                </button>
            );
        }
        render(
            <>
                <OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />
                <LiveListProvider>
                    <AddIncome />
                </LiveListProvider>
            </>,
        );
        expect(screen.getByText('Você está a 4 passos de organizar sua vida financeira')).toBeTruthy();

        await userEvent.click(screen.getByRole('button', { name: 'Salvar entrada' }));

        expect(screen.getByText('Você está a 3 passos de organizar sua vida financeira')).toBeTruthy();
        expect(fetchMock).toHaveBeenCalledTimes(1); // only the page visit: the step is marked on screen
    });

    it('takes the checklist of a new server render', () => {
        vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise(() => {})));
        const { rerender } = render(<OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />);
        rerender(<OnboardingChecklist initialSteps={buildOnboardingSteps({ ...facts, hasExpense: true })} />);
        expect(screen.getByText('Você está a 3 passos de organizar sua vida financeira')).toBeTruthy();
    });
});
