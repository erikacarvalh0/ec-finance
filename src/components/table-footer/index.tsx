'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Select } from '@/components/ecds-v1/compat';
import { PAGE_SIZE_OPTIONS } from '@/components/finance/select-options';
import fields from '@/components/form-field/index.module.css';
import { Pagination } from '@/components/pagination';
import styles from './index.module.css';

const SMALLEST_SIZE = Number(PAGE_SIZE_OPTIONS[0].value);

type Props = {
    /** Accessible name of the pages, e.g. "Paginação de despesas". */
    label: string;
    /** What the rows are, in the plural: "despesas". */
    noun: string;
    total: number;
    page: number;
    size: number;
} & (
    | { /** Server-side pages: the current URL; `page` and `size` are set on it. */ url: string; onChange?: never }
    | { /** Client-side pages (see usePaging). */ onChange: (page: number, size: number) => void; url?: never }
);

/** Brings the top of the table right before the footer to the top of the window (or of its dialog). */
function scrollToTable(footer: HTMLElement | null) {
    const before = [...document.querySelectorAll('table')].filter(
        (table) => footer && table.compareDocumentPosition(footer) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    before.at(-1)?.scrollIntoView({ block: 'start' });
}

/** The footer of every table that can grow: "Itens por página", the range shown and the pages. Nothing while every row fits in the smallest page. */
export function TableFooter({ label, noun, total, page, size, url, onChange }: Props) {
    const router = useRouter();
    const footer = useRef<HTMLElement>(null);
    const leaving = useRef(false);
    const leave = () => {
        leaving.current = true;
    };
    // Once the new rows are there: from a short last page, the window could not scroll far enough before.
    useEffect(() => {
        if (!leaving.current) return;
        leaving.current = false;
        const frame = requestAnimationFrame(() => scrollToTable(footer.current));
        return () => cancelAnimationFrame(frame);
    }, [page]);
    // Two tables may share a page, and the ECDS Select derives its id from the name.
    const name = 'size' + useId();
    if (total <= SMALLEST_SIZE) return null;

    const pages = Math.max(1, Math.ceil(total / size));
    const href = (nextPage: number, nextSize = size) => {
        const [path, query] = (url ?? '').split('?');
        const params = new URLSearchParams(query);
        params.set('page', String(nextPage));
        params.set('size', String(nextSize));
        return `${path}?${params}`;
    };

    return (
        <footer ref={footer} className={styles.footer}>
            <div className={`${styles.size} ${fields.selectField}`}>
                <Select
                    name={name}
                    label="Itens por página"
                    value={String(size)}
                    options={PAGE_SIZE_OPTIONS}
                    onValueChange={(value) =>
                        onChange ? onChange(1, Number(value)) : router.push(href(1, Number(value)), { scroll: false })
                    }
                />
            </div>
            <span>
                Exibindo {(page - 1) * size + 1}–{Math.min(page * size, total)} de {total} {noun}
            </span>
            {onChange ? (
                <Pagination
                    label={label}
                    page={page}
                    pages={pages}
                    onLeave={leave}
                    onPageChange={(next) => onChange(next, size)}
                />
            ) : (
                <Pagination label={label} page={page} pages={pages} onLeave={leave} href={href} />
            )}
        </footer>
    );
}

/** Pages of a list that is already on the client: `visible` are the rows to show, `footer` goes to TableFooter. */
export function usePaging<T>(rows: readonly T[], initialSize = SMALLEST_SIZE) {
    const [requested, setRequested] = useState({ page: 1, size: initialSize });
    const { size } = requested;
    const page = Math.min(requested.page, Math.max(1, Math.ceil(rows.length / size)));
    return {
        visible: rows.slice((page - 1) * size, page * size),
        /** Back to the first page, e.g. after a search. */
        reset: () => setRequested({ page: 1, size }),
        footer: {
            total: rows.length,
            page,
            size,
            onChange: (nextPage: number, nextSize: number) => setRequested({ page: nextPage, size: nextSize }),
        },
    };
}
