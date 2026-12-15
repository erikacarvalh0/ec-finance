// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { DonutChart } from './index';

describe('DonutChart', () => {
    afterEach(cleanup);

    it('draws each slice as an arc from where the previous one ends, slivers included', () => {
        const { container } = render(
            <DonutChart
                total="R$ 100,00"
                segments={[
                    { name: 'Recorrente', color: '#00777A', fraction: 0.996 },
                    { name: 'Eventual', color: '#58C9D4', fraction: 0.004 },
                    { name: 'Vazio', color: '#000000', fraction: 0 },
                ]}
            />,
        );
        const paths = [...container.querySelectorAll('path')];
        expect(paths.map((path) => path.getAttribute('stroke'))).toEqual(['#00777A', '#58C9D4']);
        // The big slice takes the large arc; the sliver starts where it ends and closes at the top.
        expect(paths[0].getAttribute('d')).toMatch(/^M 100\.000 16\.000 A 84 84 0 1 1 /);
        const end = paths[0].getAttribute('d')!.split(' 1 1 ')[1];
        expect(paths[1].getAttribute('d')).toBe(`M ${end} A 84 84 0 0 1 100.000 16.000`);
        expect(container.querySelector('svg')!.innerHTML).not.toContain('dasharray');
    });

    it('draws a single whole slice as a ring', () => {
        const { container } = render(
            <DonutChart total="R$ 1,00" segments={[{ name: 'Recorrente', color: '#00777A', fraction: 1 }]} />,
        );
        expect(container.querySelectorAll('path')).toHaveLength(0);
        expect(container.querySelectorAll('circle[stroke="#00777A"]')).toHaveLength(1);
    });
});
