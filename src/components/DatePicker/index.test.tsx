// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DatePicker } from './index';

afterEach(cleanup);

describe('Portuguese date picker', () => {
    it('exposes exactly one labeled field and submits ISO dates', () => {
        const { container } = render(
            <form>
                <label>
                    Data do pagamento
                    <DatePicker name="date" defaultValue="2026-11-30" required />
                </label>
            </form>,
        );
        const input = screen.getByLabelText('Data do pagamento') as HTMLInputElement;
        const form = container.querySelector('form')!;
        expect(input.value).toBe('30/11/2026');
        expect(input.required).toBe(true);
        expect(new FormData(form).getAll('date')).toEqual(['2026-11-30']);
        fireEvent.change(input, { target: { value: '20/01/2020' } });
        expect(new FormData(form).getAll('date')).toEqual(['2020-01-20']);
        fireEvent.change(input, { target: { value: '31/02/2026' } });
        expect(input.validity.valid).toBe(false);
        expect(new FormData(form).get('date')).toBe('');
    });

    it('notifies controlled consumers outside a form', () => {
        const change = vi.fn();
        render(<DatePicker label="Data final" value="2026-11-30" onChange={(event) => change(event.target.value)} />);
        fireEvent.change(screen.getByLabelText('Data final'), { target: { value: '01/12/2026' } });
        expect(change).toHaveBeenCalledWith('2026-12-01');
    });
});
