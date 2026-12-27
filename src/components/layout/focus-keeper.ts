'use client';

import { useEffect } from 'react';

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
const ROW = 'tr, li, [role="row"]';
const QUIET = 150;
const WAIT = 600;
const RETURN = 2000;

/** A control, and how to find it again when its list is drawn anew: its tag and its name. */
type Key = { node: HTMLElement; tag: string; name: string };

type Spot = { self: Key; next: Key | null; previous: Key | null; list: Element | null };

const usable = (element: Element | null | undefined): element is HTMLElement =>
    element instanceof HTMLElement && element.isConnected && (element.checkVisibility?.() ?? true);

const controls = (root: Element) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(usable);

const nameOf = (element: HTMLElement) =>
    (element.getAttribute('aria-label') ?? element.textContent ?? '').trim().replace(/\s+/g, ' ');

const keyOf = (node: HTMLElement): Key => ({ node, tag: node.tagName, name: nameOf(node) });

/** The control itself, or the one with its tag and name when its list was drawn again. */
function find(key: Key | null): HTMLElement | null {
    if (!key) return null;
    if (usable(key.node)) return key.node;
    if (!key.name) return null;
    return (
        [...document.querySelectorAll<HTMLElement>(key.tag)].find(
            (element) => usable(element) && !element.closest('dialog') && nameOf(element) === key.name,
        ) ?? null
    );
}

/** The control at the same place in a neighbouring row. */
function sameIn(row: Element | null, index: number): Key | null {
    if (!row) return null;
    const found = controls(row);
    return found.length > 0 ? keyOf(found[Math.min(index, found.length - 1)]) : null;
}

/** Where focus goes: the control itself, the same control in the next row, the previous one, the list, the page. */
function target(spot: Spot): HTMLElement | null {
    const found = find(spot.self) ?? find(spot.next) ?? find(spot.previous);
    if (found) return found;
    if (spot.list?.isConnected) {
        const first = controls(spot.list)[0];
        if (first) return first;
    }
    return document.querySelector<HTMLElement>('main');
}

/**
 * Focus is never lost to <body> (WCAG 2.4.3): when a row that had it is
 * archived or deleted, or a dialog closes and the control that opened it is
 * gone, focus moves to the closest control that is still there. A click on an
 * empty part of the page is left alone: what had focus is still there.
 * Controls inside dialogs are not tracked: a dialog gives focus back itself.
 */
export function useFocusKeeper() {
    useEffect(() => {
        let spot: Spot | null = null;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let since = 0;
        /** Focus was put on a stand-in: if what was lost comes back soon, it goes back there. */
        let standIn: { on: HTMLElement; lost: Key; until: number } | null = null;
        const remember = (event: FocusEvent) => {
            const element = event.target;
            // A dialog gives focus back to its opener by itself.
            if (!(element instanceof HTMLElement) || element.closest('dialog')) return;
            const row = element.closest(ROW);
            const index = row ? Math.max(0, controls(row).indexOf(element)) : 0;
            spot = {
                self: keyOf(element),
                next: sameIn(row?.nextElementSibling ?? null, index),
                previous: sameIn(row?.previousElementSibling ?? null, index),
                list: row?.parentElement?.closest('table, ul, ol, section') ?? null,
            };
        };

        const decide = () => {
            timer = undefined;
            const active = document.activeElement;
            if (standIn) {
                const { on, lost, until } = standIn;
                // Moved on, or too late: the stand-in is where focus is now.
                if (performance.now() > until || (active !== on && active !== document.body)) standIn = null;
                else {
                    const back = find(lost);
                    if (back) {
                        standIn = null;
                        back.focus();
                        return;
                    }
                }
            }
            if (active && active !== document.body) return;
            if (!spot || document.querySelector('dialog[open]')) return;
            // Still there: focus left it on purpose (a click on an empty part of the page).
            if (usable(spot.self.node)) return;
            const lost = spot.self;
            const on = target(spot);
            if (!on) return;
            // On a slow device the row can take longer to come back than the wait above.
            if (!find(lost)) standIn = { on, lost: standIn?.lost ?? lost, until: performance.now() + RETURN };
            on.focus();
        };

        // A list often takes a row out and puts it back a moment later: decide once
        // it has been still for QUIET ms, and at most WAIT ms after it started.
        const check = () => {
            const now = performance.now();
            if (timer === undefined) since = now;
            clearTimeout(timer);
            timer = setTimeout(decide, Math.max(0, Math.min(QUIET, since + WAIT - now)));
        };

        // A click on something that takes no focus: what happens next is the user's choice.
        const forget = (event: PointerEvent) => {
            if (event.target instanceof Element && !event.target.closest(FOCUSABLE)) spot = null;
        };

        const observer = new MutationObserver(check);
        observer.observe(document.body, { childList: true, subtree: true });
        document.addEventListener('focusin', remember);
        document.addEventListener('pointerdown', forget, true);
        // `close` does not bubble: listen while it goes down.
        document.addEventListener('close', check, true);
        return () => {
            clearTimeout(timer);
            observer.disconnect();
            document.removeEventListener('focusin', remember);
            document.removeEventListener('pointerdown', forget, true);
            document.removeEventListener('close', check, true);
        };
    }, []);
}
