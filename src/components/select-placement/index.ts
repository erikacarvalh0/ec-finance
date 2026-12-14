'use client';

import { useEffect } from 'react';

const OPTIONS_MAX_HEIGHT = 300;

/**
 * Puts an open ECDS Select list right under its field (or above it when there
 * is more room there), fixed to the viewport. Absolutely positioned, the list
 * grew the page or dialog a scrollbar (and the sticky menu scrolled away) and
 * could end up hidden below the fold.
 */
export function placeOptions(list: HTMLElement) {
    const anchor = list.parentElement?.querySelector('.input')?.getBoundingClientRect();
    if (!anchor) return;
    const below = window.innerHeight - anchor.bottom - 8;
    const above = anchor.top - 8;
    const upward = below < Math.min(OPTIONS_MAX_HEIGHT, list.scrollHeight) && above > below;
    Object.assign(list.style, {
        position: 'fixed',
        zIndex: '1000',
        left: `${anchor.left}px`,
        width: `${anchor.width}px`,
        top: upward ? '' : `${anchor.bottom}px`,
        bottom: upward ? `${window.innerHeight - anchor.top}px` : '',
        maxHeight: `${Math.min(OPTIONS_MAX_HEIGHT, upward ? above : below)}px`,
    });
}

/** Keeps every open Select list in the document floating under its field (see `placeOptions`). */
export function useFloatingSelectOptions() {
    useEffect(() => {
        const placeAll = () => document.querySelectorAll<HTMLElement>('.option__container').forEach(placeOptions);
        const observer = new MutationObserver(placeAll);
        observer.observe(document.body, { childList: true, subtree: true });
        // Capture: scrolling a dialog or any scroll box moves the fields too.
        window.addEventListener('scroll', placeAll, true);
        window.addEventListener('resize', placeAll);
        return () => {
            observer.disconnect();
            window.removeEventListener('scroll', placeAll, true);
            window.removeEventListener('resize', placeAll);
        };
    }, []);
}
