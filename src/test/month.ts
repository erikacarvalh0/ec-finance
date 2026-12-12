import { fireEvent, screen, within } from '@testing-library/react';

const NAMES = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
];

/**
 * Picks `YYYY-MM` (or clears with '') in the MonthField labelled `label`,
 * through its month grid like a person would.
 */
export function pickMonth(label: string, value: string) {
    fireEvent.click(screen.getByRole('button', { name: label }));
    const panel = screen.getByRole('dialog', { name: `Escolher ${label.toLowerCase()}` });
    if (!value) {
        fireEvent.click(within(panel).getByRole('button', { name: 'Limpar' }));
        return;
    }
    const [year, month] = value.split('-').map(Number);
    for (let guard = 0; guard < 100; guard++) {
        const shown = Number(within(panel).getByText(/^\d{4}$/).textContent);
        if (shown === year) break;
        fireEvent.click(within(panel).getByRole('button', { name: shown < year ? 'Próximo ano' : 'Ano anterior' }));
    }
    fireEvent.click(within(panel).getByRole('button', { name: `${NAMES[month - 1]} de ${year}` }));
}
