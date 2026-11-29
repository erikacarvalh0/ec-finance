// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { FormFeedback } from './index';
afterEach(cleanup);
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
