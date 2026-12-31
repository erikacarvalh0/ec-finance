'use client';

import { createPortal } from 'react-dom';
import { Button } from '@/components/ecds-v1/compat';
import { useFloatingMenu } from './use-floating-menu';
import styles from './index.module.css';

export type RowAction = { label: string; onSelect: () => void; disabled?: boolean };

/**
 * The "…" button of a table row and its menu, the one the expense table uses.
 */
export function RowActions({
    label,
    items,
}: {
    /** Names the button: "Ações de <row>". */ label: string;
    items: RowAction[];
}) {
    const { open, triggerRef, menuRef, position, toggle, close, handleKeyDown } = useFloatingMenu('end');

    return (
        <div ref={triggerRef} className={styles.actions} onKeyDown={handleKeyDown}>
            <Button variant="ghost" type="button" aria-label={label} aria-expanded={open} onClick={toggle}>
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
                                    // Focus back on "…" first: a dialog the item opens gives focus back to it when it closes.
                                    close();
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
