// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { FormFeedback } from './index';
afterEach(() => {
    cleanup();
    vi.useRealTimers();
});
it('keeps a stable polite status region and renders only confirmed messages', () => {
    const { rerender } = render(<FormFeedback message="" />);
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    rerender(<FormFeedback message="Despesa registrada com sucesso." />);
    expect(screen.getByRole('status')).toBe(status);
    expect(status.textContent).toBe('Despesa registrada com sucesso.');
    expect(status.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(status.querySelector('button, a')).toBeNull();
    rerender(<FormFeedback message="" />);
    expect(status.textContent).toBe('');
});

it('dismisses after two seconds and restarts for a subsequent confirmation', () => {
    vi.useFakeTimers();
    const { rerender } = render(<FormFeedback message="Despesa registrada com sucesso." />);
    const status = screen.getByRole('status');
    act(() => vi.advanceTimersByTime(1999));
    expect(status.textContent).toBe('Despesa registrada com sucesso.');
    act(() => vi.advanceTimersByTime(1));
    expect(status.textContent).toBe('');
    rerender(<FormFeedback message="" />);
    rerender(<FormFeedback message="Despesa registrada com sucesso." />);
    expect(status.textContent).toBe('Despesa registrada com sucesso.');
    act(() => vi.advanceTimersByTime(2000));
    expect(status.textContent).toBe('');
});
