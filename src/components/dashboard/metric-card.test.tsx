// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { MetricCard } from './metric-card';

vi.mock('@erikacarvalho/react/Card', () => ({
    Card: ({ children }: { children: ReactNode }) => <article>{children}</article>,
}));

afterEach(cleanup);

it('renders the title, value, decorative icon and extra content', () => {
    render(
        <MetricCard title="Despesas atrasadas" value="R$ 10,00" icon={<svg data-testid="icon" />}>
            <p>1 ocorrência(s) pendente(s)</p>
        </MetricCard>,
    );

    expect(screen.getByRole('heading', { name: 'Despesas atrasadas' })).toBeTruthy();
    expect(screen.getByText('R$ 10,00')).toBeTruthy();
    expect(screen.getByTestId('icon').parentElement?.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByText('1 ocorrência(s) pendente(s)')).toBeTruthy();
});
