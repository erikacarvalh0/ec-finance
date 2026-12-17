'use client';

import { Fragment, type ReactNode } from 'react';
import { DataTable } from '@/components/data-table';
import { useLiveItems, type LiveRow } from '@/components/live-list';
import { TableFooter, usePaging } from '.';

/**
 * A DataTable with the standard footer, for rows a server page builds
 * (`<tr>`s). With `liveKey`, rows added on this page show up too (see live-list).
 */
export function PagedTable({
    label,
    head,
    rows,
    liveKey = '',
    noun,
    initialSize,
    whenNeeded,
}: {
    label: string;
    /** The `<thead>`. */
    head: ReactNode;
    rows: readonly LiveRow[];
    liveKey?: string;
    noun: readonly [string, string];
    initialSize?: number;
    whenNeeded?: boolean;
}) {
    const { visible, footer } = usePaging(useLiveItems(liveKey, rows), initialSize);
    return (
        <>
            <DataTable label={label}>
                {head}
                <tbody>
                    {visible.map((row) => (
                        <Fragment key={row.id}>{row.node}</Fragment>
                    ))}
                </tbody>
            </DataTable>
            <TableFooter label={`Paginação: ${label}`} noun={noun} whenNeeded={whenNeeded} {...footer} />
        </>
    );
}
