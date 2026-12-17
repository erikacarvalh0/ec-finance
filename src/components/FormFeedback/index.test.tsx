// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Confirmations, confirmSaved, FormFeedback } from './index';

beforeEach(() => {
    vi.useFakeTimers();
});
afterEach(() => {
    act(() => vi.runAllTimers());
    cleanup();
    vi.useRealTimers();
});

const status = () => screen.getByRole('status');

it('shows a form message in the one status region of the layout', () => {
    const page = (message: string) => (
        <>
            <FormFeedback message={message} />
            <Confirmations />
        </>
    );
    const { rerender } = render(page(''));
    const region = status();
    expect(region.textContent).toBe('');
    rerender(page('Despesa registrada com sucesso.'));
    expect(status()).toBe(region);
    expect(region.textContent).toBe('Despesa registrada com sucesso.');
    expect(region.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(region.querySelector('[popover="manual"]')).toBeTruthy();
});

it('stays when the component that saved is gone, then leaves on its own', () => {
    render(<Confirmations />);
    const form = render(<FormFeedback message="Alterações salvas." />);
    form.unmount();
    act(() => vi.advanceTimersByTime(3999));
    expect(status().textContent).toBe('Alterações salvas.');
    act(() => vi.advanceTimersByTime(1));
    expect(status().textContent).toBe('');
});

it('shows the latest message for its whole time, also when it repeats', () => {
    render(<Confirmations />);
    act(() => confirmSaved('Saldo atualizado.'));
    act(() => vi.advanceTimersByTime(3000));
    act(() => confirmSaved('Saldo atualizado.'));
    act(() => vi.advanceTimersByTime(3000));
    expect(status().textContent).toBe('Saldo atualizado.');
    act(() => vi.advanceTimersByTime(1000));
    expect(status().textContent).toBe('');
});
