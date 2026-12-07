// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { PageHeader } from '.';

afterEach(cleanup);

it('renders the title as the page heading with description and actions', () => {
    render(
        <PageHeader title="Despesas" description="Gerencie suas despesas." actions={<button>Nova despesa</button>} />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Despesas' })).toBeTruthy();
    expect(screen.getByText('Gerencie suas despesas.')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Nova despesa' })).toBeTruthy();
});

it('omits the optional parts and shows a back link and extra content', () => {
    const { container } = render(
        <PageHeader back={{ href: '/cards', label: 'Voltar aos cartões' }} title="Fatura">
            <p>Extra</p>
        </PageHeader>,
    );
    expect(screen.getByRole('link', { name: '← Voltar aos cartões' }).getAttribute('href')).toBe('/cards');
    expect(screen.getByText('Extra')).toBeTruthy();
    expect(container.querySelectorAll('p')).toHaveLength(1);
    expect(screen.queryByRole('button')).toBeNull();
});
