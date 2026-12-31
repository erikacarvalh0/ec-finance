'use client';

import { useState } from 'react';
import { CategoryPicker, type CategoryOption } from '@/components/CategoryPicker';
import { useCategoryChange } from '@/components/CategoryPicker/use-category-change';

/** The category of an invoice line, changed by clicking on it. */
export function InvoiceLineCategory({
    expenseId,
    from,
    ...line
}: {
    expenseId: string;
    from: { month: string; chargeMonth: string };
    of: string;
    name: string;
    color?: string | null;
    categories: CategoryOption[];
}) {
    const { change, error } = useCategoryChange('/api/expenses/bulk-category');
    // The picked category shows until the page brings the saved one.
    const [picked, setPicked] = useState<{ over: string; name: string; color?: string | null } | null>(null);
    const shown = picked?.over === line.name ? picked : line;
    return (
        <>
            <CategoryPicker
                {...line}
                name={shown.name}
                color={shown.color}
                onPick={(category) =>
                    change(
                        { items: [{ id: expenseId, from }], categoryId: category?.id ?? null },
                        {
                            show: () =>
                                setPicked({
                                    over: line.name,
                                    name: category?.name ?? 'Sem categoria',
                                    color: category?.color,
                                }),
                            undo: () => setPicked(null),
                        },
                    )
                }
            />
            {error}
        </>
    );
}
