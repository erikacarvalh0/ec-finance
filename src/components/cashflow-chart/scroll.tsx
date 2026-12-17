'use client';

import { useLayoutEffect, useRef, type ReactNode } from 'react';

/**
 * The chart's sideways scroll, for when its months don't fit. It starts at the
 * current month (the one before the first projection), or at the latest one.
 */
export function ChartScroll({
    label,
    period,
    className,
    children,
}: {
    label: string;
    /** The month to start at; the latest when left out. */
    period?: string;
    className: string;
    children: ReactNode;
}) {
    const region = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => {
        const element = region.current;
        if (!element) return;
        const month = period && element.querySelector<HTMLElement>(`[data-period="${period}"]`);
        const months = month && month.parentElement;
        const left = months ? month.offsetLeft - months.offsetLeft : element.scrollWidth;
        // At once: the app scrolls smoothly by default.
        element.scrollTo?.({ left, behavior: 'instant' });
    }, [period]);
    return (
        <div ref={region} className={className} role="region" aria-label={label} tabIndex={0}>
            {children}
        </div>
    );
}
