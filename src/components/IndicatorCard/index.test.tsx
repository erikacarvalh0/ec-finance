import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IndicatorCard, IndicatorGrid } from './index';

describe('IndicatorCard', () => {
    it('renders monetary values and optional supporting content', () => {
        render(
            <IndicatorGrid label="Indicadores">
                <IndicatorCard
                    title="Total do mês"
                    value="R$ 18.000,00"
                    icon="income"
                    detail="Últimos 6 meses"
                    footer={<a href="/reports">Ver relatório</a>}
                />
            </IndicatorGrid>,
        );

        expect(screen.getByRole('region', { name: 'Indicadores' })).toBeTruthy();
        expect(screen.getByRole('heading', { name: 'Total do mês' })).toBeTruthy();
        expect(screen.getByText('R$ 18.000,00')).toBeTruthy();
        expect(screen.getByText('Últimos 6 meses')).toBeTruthy();
        expect(screen.getByRole('link', { name: 'Ver relatório' })).toBeTruthy();
    });

    it('preserves unavailable values and negative tone', () => {
        render(<IndicatorCard title="Variação" value="—" icon="variation" tone="negative" />);
        expect(screen.getByText('—').getAttribute('data-tone')).toBe('negative');
    });
});
