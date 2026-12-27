'use client';

import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ecds-v1/compat';
import styles from './index.module.css';

export type RowAction = { label: string; onSelect: () => void; disabled?: boolean };

/**
 * The "…" button of a table row and its menu, the one the expense table uses.
 * The menu is portaled and fixed-positioned, so no table or card clips it.
 */
export function RowActions({
    label,
    items,
}: {
    /** Names the button: "Ações de <row>". */ label: string;
    items: RowAction[];
}) {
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
            setPosition({
                top: Math.max(8, Math.min(top, window.innerHeight - menu.height - 8)),
                left: Math.max(8, Math.min(anchor.right - menu.width, window.innerWidth - menu.width - 8)),
            });
        }

        function handleOutside(event: PointerEvent) {
            const target = event.target;
            if (target instanceof Node && !triggerRef.current?.contains(target) && !menuRef.current?.contains(target)) {
                setOpen(false);
            }
        }

        updatePosition();
        menuRef.current?.querySelector('button')?.focus();
        window.addEventListener('resize', updatePosition);
        window.addEventListener('scroll', updatePosition, true);
        document.addEventListener('pointerdown', handleOutside);
        return () => {
            window.removeEventListener('resize', updatePosition);
            window.removeEventListener('scroll', updatePosition, true);
            document.removeEventListener('pointerdown', handleOutside);
        };
    }, [open]);

    function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
        if (event.key === 'Escape') {
            setOpen(false);
            triggerRef.current?.querySelector('button')?.focus();
        }
    }

    return (
        <div ref={triggerRef} className={styles.actions} onKeyDown={handleKeyDown}>
            <Button
                variant="ghost"
                type="button"
                aria-label={label}
                aria-expanded={open}
                onClick={() => setOpen((previous) => !previous)}
            >
                …
            </Button>
            {open &&
                createPortal(
                    <div ref={menuRef} className={styles.menu} style={position}>
                        {items.map((item) => (
                            // A native button: the ECDS one animates its height on hover, which made the menu jump.
                            <button
                                className={styles.item}
                                key={item.label}
                                type="button"
                                disabled={item.disabled}
                                onClick={() => {
                                    setOpen(false);
                                    // Focus back on "…" first: a dialog the item opens gives focus back to it when it closes.
                                    triggerRef.current?.querySelector('button')?.focus();
                                    item.onSelect();
                                }}
                            >
                                {item.label}
                            </button>
                        ))}
                    </div>,
                    document.body,
                )}
        </div>
    );
}
