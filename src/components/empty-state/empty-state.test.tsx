// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { EmptyState } from '.';

afterEach(cleanup);

it('shows the message, hint and action', () => {
    render(
        <EmptyState
            message="Nenhum investimento corresponde aos filtros."
            hint="Ajuste a busca."
            action={<a href="/investments">Limpar filtros</a>}
        />,
    );
    expect(screen.getByText('Nenhum investimento corresponde aos filtros.')).toBeTruthy();
    expect(screen.getByText('Ajuste a busca.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Limpar filtros' }).getAttribute('href')).toBe('/investments');
});

it('uses a different look when compact and renders only the message', () => {
    const { container, rerender } = render(<EmptyState message="Nada aqui." />);
    const full = (container.firstChild as HTMLElement).className;
    rerender(<EmptyState compact message="Nada aqui." />);
    expect((container.firstChild as HTMLElement).className).not.toBe(full);
    expect(container.querySelectorAll('p')).toHaveLength(1);
});
