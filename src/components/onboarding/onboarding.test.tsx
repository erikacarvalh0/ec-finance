// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { buildOnboardingSteps } from '@/modules/onboarding/steps';
import { OnboardingChecklist } from '.';

const pathname = vi.hoisted(() => ({ value: '/expenses' }));
vi.mock('next/navigation', () => ({ usePathname: () => pathname.value }));

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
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
        expect(screen.getByText('Conclua as etapas anteriores e depois abra a Visão geral.')).toBeTruthy();
    });

    it('tells the server which page was opened, and goes away when the server says it is done', async () => {
        const fetchMock = respond(null);
        vi.stubGlobal('fetch', fetchMock);
        render(<OnboardingChecklist initialSteps={buildOnboardingSteps(facts)} />);

        expect(fetchMock).toHaveBeenCalledWith(
            '/api/onboarding',
            expect.objectContaining({ method: 'POST', body: JSON.stringify({ pathname: '/expenses' }) }),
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
});
