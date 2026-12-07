// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { DataTable } from '.';

afterEach(cleanup);

it('renders a keyboard-scrollable, labelled region around the table', () => {
    render(
        <DataTable label="Histórico de entradas">
            <thead>
                <tr>
                    <th scope="col">Descrição</th>
                </tr>
            </thead>
            <tbody>
                <tr>
                    <td>Salário</td>
                </tr>
            </tbody>
        </DataTable>,
    );
    const region = screen.getByRole('region', { name: 'Histórico de entradas' });
    expect(region.tabIndex).toBe(0);
    expect(region.querySelector('table')).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Descrição' })).toBeTruthy();
    expect(screen.getByRole('cell', { name: 'Salário' })).toBeTruthy();
});

it('adds the numeric-columns class only when asked', () => {
    const { container, rerender } = render(
        <DataTable label="t">
            <tbody />
        </DataTable>,
    );
    const plain = container.querySelector('table')!.className;
    rerender(
        <DataTable label="t" numbers="after-first">
            <tbody />
        </DataTable>,
    );
    expect(container.querySelector('table')!.className.split(' ').length).toBe(plain.split(' ').length + 1);
});
