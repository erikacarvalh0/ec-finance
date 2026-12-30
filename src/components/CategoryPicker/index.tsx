'use client';

import { createPortal } from 'react-dom';
import { CategoryBadge } from '@/components/category-badge';
import { useFloatingMenu } from '@/components/row-actions/use-floating-menu';
import styles from './index.module.css';

export type CategoryOption = { id: string; name: string; color?: string | null };

/** A category badge that opens the list of categories; picking another one calls `onPick` (null: none). */
export function CategoryPicker({
    of,
    name,
    color,
    categories,
    onPick,
}: {
    /** What the category is of, e.g. the expense's description. */
    of: string;
    name: string;
    color?: string | null;
    categories: CategoryOption[];
    onPick: (category: CategoryOption | null) => void;
}) {
    const { open, triggerRef, menuRef, position, toggle, close, handleKeyDown } = useFloatingMenu('start');
    // Names are unique per type, and no category reads as "Sem categoria".
    const current = categories.find((category) => category.name === name);

    return (
        <div ref={triggerRef} className={styles.picker} onKeyDown={handleKeyDown}>
            <button
                type="button"
                className={styles.trigger}
                aria-label={`Categoria de ${of}: ${name}`}
                title="Mudar categoria"
                aria-expanded={open}
                onClick={toggle}
            >
                <CategoryBadge name={name} color={color} />
            </button>
            {open &&
                createPortal(
                    <div
                        ref={menuRef}
                        role="group"
                        aria-label={`Mudar categoria de ${of}`}
                        className={styles.menu}
                        style={position}
                    >
                        {[...categories, null].map((category) => (
                            <button
                                key={category?.id ?? 'none'}
                                type="button"
                                className={styles.option}
                                aria-pressed={category?.id === current?.id}
                                onClick={() => {
                                    close();
                                    if (category?.id !== current?.id) onPick(category);
                                }}
                            >
                                <CategoryBadge name={category?.name ?? 'Sem categoria'} color={category?.color} />
                            </button>
                        ))}
                    </div>,
                    document.body,
                )}
        </div>
    );
}
