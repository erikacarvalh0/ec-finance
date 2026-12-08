// @vitest-environment jsdom
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, it, expect, vi } from 'vitest';
import { MonthSelector } from './month-selector';

const { push } = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({
    useRouter: () => ({ push }),
}));

afterEach(cleanup);

it('navigates to the month picked in the Portuguese month grid', () => {
    render(<MonthSelector month="2026-11" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mês' }));
    fireEvent.click(screen.getByRole('button', { name: 'outubro de 2026' }));
    expect(push).toHaveBeenCalledWith('/?month=2026-10');
});

it('always has a month: it cannot be cleared', () => {
    push.mockClear();
    render(<MonthSelector month="2026-11" />);
    fireEvent.click(screen.getByRole('button', { name: 'Mês' }));
    expect(screen.queryByRole('button', { name: 'Limpar' })).toBeNull();
    expect(push).not.toHaveBeenCalled();
});
