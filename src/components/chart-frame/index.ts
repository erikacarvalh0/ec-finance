'use client';

import { useCallback, useState } from 'react';
import { formatCurrency } from '@/lib/money';
import { compactCurrency } from './compact';

/**
 * The frame of an SVG chart drawn at its real size, so its text has the same
 * size on a phone and on a desktop (a scaled viewBox left 4px labels on
 * phones). Give `ref` to the svg and draw between `left` and `right`.
 */
export function useChartFrame(count = 0) {
    // Until it is measured (server render included), a medium card.
    const [width, setWidth] = useState(740);
    const ref = useCallback((svg: SVGSVGElement | null) => {
        if (!svg || typeof ResizeObserver === 'undefined') return;
        // The room around it: the svg's own width follows the viewBox it is drawn with.
        const room = svg.parentElement ?? svg;
        const observer = new ResizeObserver(() => {
            const next = Math.round(svg.getBoundingClientRect().width);
            if (next > 0) setWidth(next);
        });
        observer.observe(room);
        return () => observer.disconnect();
    }, []);
    const narrow = width < 480;
    const left = narrow ? 72 : 116;
    const right = width - 36;
    const last = count - 1;
    // About 84px for each "dez. de 2026".
    const every = Math.max(1, Math.ceil(last / Math.max(1, Math.floor((right - left) / 84))));
    return {
        ref,
        width,
        left,
        right,
        /** An axis value: "R$ 8,25 mi" where the full one has no room. */
        axis: (cents: number) => (narrow ? compactCurrency(cents) : formatCurrency(Math.round(cents))),
        /** Whether the point at `index` has room for its month: always the last, then one in so many. */
        hasLabel: (index: number) => index === last || (index % every === 0 && last - index >= every),
    };
}
