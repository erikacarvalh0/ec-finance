// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PdfButton } from './pdf-button';

afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
});

it('prints with the report as the file name, and gives the page its title back', () => {
    document.title = 'Relatórios | Finance';
    const names: string[] = [];
    vi.stubGlobal('print', () => names.push(document.title));
    render(<PdfButton fileName="Relatório financeiro 2026-07 a 2026-12 - Finance" />);
    fireEvent.click(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(names).toEqual(['Relatório financeiro 2026-07 a 2026-12 - Finance']);
    window.dispatchEvent(new Event('afterprint'));
    expect(document.title).toBe('Relatórios | Finance');
});
