// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useState } from 'react';
import { useFocusKeeper } from './focus-keeper';

afterEach(cleanup);

/** A list whose rows can be removed, or drawn again from scratch. */
function List({ initial, delay = 30 }: { initial: string[]; delay?: number }) {
    useFocusKeeper();
    const [rows, setRows] = useState(initial);
    const [round, setRound] = useState(0);
    return (
        <main tabIndex={-1}>
            <button type="button" onClick={() => setRound(round + 1)}>
                Redesenhar
            </button>
            <ul>
                {rows.map((row) => (
                    // A new key each round: every row is a new element.
                    <li key={`${row}-${round}`}>
                        <input type="checkbox" aria-label={`Selecionar ${row}`} />
                        <button type="button" aria-label={`Ações de ${row}`} />
                        <button type="button" onClick={() => setRows(rows.filter((other) => other !== row))}>
                            Arquivar {row}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                // Saved: out of the list, and back a moment later.
                                setRows(rows.filter((other) => other !== row));
                                setTimeout(() => setRows(rows), delay);
                            }}
                        >
                            Salvar {row}
                        </button>
                    </li>
                ))}
            </ul>
        </main>
    );
}

describe('useFocusKeeper', () => {
    it('moves focus to the same control of the next row when its row goes away', async () => {
        render(<List initial={['Aluguel', 'Mercado', 'Luz']} />);
        screen.getByRole('button', { name: 'Arquivar Mercado' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Arquivar Mercado' }));
        await waitFor(() => expect(document.activeElement?.textContent).toBe('Arquivar Luz'));
    });

    it('takes the previous row when the last one goes away, then the page', async () => {
        render(<List initial={['Aluguel', 'Luz']} />);
        screen.getByRole('button', { name: 'Arquivar Luz' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Arquivar Luz' }));
        await waitFor(() => expect(document.activeElement?.textContent).toBe('Arquivar Aluguel'));
        fireEvent.click(screen.getByRole('button', { name: 'Arquivar Aluguel' }));
        await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('main')));
    });

    it('finds the same control again when the list is drawn anew', async () => {
        render(<List initial={['Aluguel', 'Mercado']} />);
        const before = screen.getByRole('button', { name: 'Ações de Mercado' });
        before.focus();
        fireEvent.click(screen.getByRole('button', { name: 'Redesenhar' }));
        before.focus(); // the click moved focus; put it back before the list changes
        fireEvent.click(screen.getByRole('button', { name: 'Redesenhar' }));
        await waitFor(() => {
            expect(document.activeElement).not.toBe(before);
            expect(document.activeElement?.getAttribute('aria-label')).toBe('Ações de Mercado');
        });
    });

    it('waits for a row that is taken out and put back', async () => {
        render(<List initial={['Aluguel', 'Mercado', 'Luz']} />);
        screen.getByRole('button', { name: 'Ações de Mercado' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Mercado' }));
        await waitFor(() => expect(document.activeElement?.getAttribute('aria-label')).toBe('Ações de Mercado'));
    });

    it('goes back when the row returns late, on a slow device', async () => {
        render(<List initial={['Aluguel', 'Mercado', 'Luz']} delay={500} />);
        const name = () => document.activeElement?.getAttribute('aria-label');
        screen.getByRole('button', { name: 'Ações de Mercado' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Mercado' }));
        await waitFor(() => expect(name()).toBe('Ações de Luz'));
        await waitFor(() => expect(name()).toBe('Ações de Mercado'));
    });

    it('stays where the person went when the row returns late', async () => {
        render(<List initial={['Aluguel', 'Mercado', 'Luz']} delay={500} />);
        const name = () => document.activeElement?.getAttribute('aria-label');
        screen.getByRole('button', { name: 'Ações de Mercado' }).focus();
        fireEvent.click(screen.getByRole('button', { name: 'Salvar Mercado' }));
        await waitFor(() => expect(name()).toBe('Ações de Luz'));
        screen.getByRole('button', { name: 'Ações de Aluguel' }).focus();
        await screen.findByRole('button', { name: 'Ações de Mercado' });
        await new Promise((resolve) => setTimeout(resolve, 250));
        expect(name()).toBe('Ações de Aluguel');
    });

    it('leaves focus alone after a click on an empty part of the page', async () => {
        render(<List initial={['Aluguel', 'Mercado']} />);
        screen.getByRole('button', { name: 'Ações de Mercado' }).focus();
        fireEvent.pointerDown(screen.getByRole('list'));
        (document.activeElement as HTMLElement).blur();
        // Its row goes away later (another tab, a live update): focus stays where the click left it.
        fireEvent.click(screen.getByRole('button', { name: 'Arquivar Mercado' }));
        await new Promise((resolve) => setTimeout(resolve, 50));
        expect(document.activeElement).toBe(document.body);
    });
});
