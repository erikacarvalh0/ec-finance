'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';

/**
 * A menu that opens beside its button: portaled and fixed-positioned, so no
 * table or card clips it. `align`: the edge it shares with the button. Opening
 * it focuses the current option (`aria-pressed`) or the first one.
 */
export function useFloatingMenu(align: 'start' | 'end') {
    const [open, setOpen] = useState(false);
    const triggerRef = useRef<HTMLDivElement>(null);
    const menuRef = useRef<HTMLDivElement>(null);
    const [position, setPosition] = useState({ top: 0, left: 0 });

    useEffect(() => {
        if (!open) return;

        function updatePosition() {
            const anchor = triggerRef.current?.getBoundingClientRect();
            const menu = menuRef.current?.getBoundingClientRect();
            if (!anchor || !menu) return;
            const below = window.innerHeight - anchor.bottom;
            const top =
                below >= menu.height + 8 || below >= anchor.top ? anchor.bottom + 4 : anchor.top - menu.height - 4;
            const left = align === 'end' ? anchor.right - menu.width : anchor.left;
            setPosition({
                top: Math.max(8, Math.min(top, window.innerHeight - menu.height - 8)),
                left: Math.max(8, Math.min(left, window.innerWidth - menu.width - 8)),
            });
        }

        function handleOutside(event: PointerEvent) {
            const target = event.target;
            if (target instanceof Node && !triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
                setOpen(false);
            }
        }

        updatePosition();
        const menu = menuRef.current;
        (menu?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? menu?.querySelector('button'))?.focus();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        document.addEventListener('pointerdown', handleOutside);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('pointerdown', handleOutside);
        };
    }, [open, align]);

    const focusTrigger = () => triggerRef.current?.querySelector('button')?.focus();

    return {
        open,
        triggerRef,
        menuRef,
        position,
        toggle: () => setOpen((previous) => !previous),
        /** Closes it with the focus back on its button. */
        close: () => {
            setOpen(false);
            focusTrigger();
        },
        /** For the element around the button: the menu's key events bubble to it through the portal. */
        handleKeyDown: (event: KeyboardEvent) => {
            if (!open) return;
            if (event.key === 'Escape') {
                setOpen(false);
                focusTrigger();
            }
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
            const options = [...(menuRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled)') ?? [])];
            const from = options.indexOf(document.activeElement as HTMLElement);
            if (!step || from < 0) return;
            event.preventDefault();
            options[(from + step + options.length) % options.length].focus();
        },
    };
}
