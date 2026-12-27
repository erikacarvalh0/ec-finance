'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { formatMonth } from '@/lib/format';
import { currentDate } from '@/lib/local-date';
import styles from './index.module.css';
import { useFilterChange } from './filter-bar';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTH_NAMES = [
    'janeiro',
    'fevereiro',
    'março',
    'abril',
    'maio',
    'junho',
    'julho',
    'agosto',
    'setembro',
    'outubro',
    'novembro',
    'dezembro',
];
const PANEL_WIDTH = 264;
const PANEL_HEIGHT = 230;
const isMonth = (value: string) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** Fixed under the field (or above it when there is no room), so no card or dialog clips it. */
function placePanel(anchor: DOMRect): CSSProperties {
    const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
    const below = window.innerHeight - anchor.bottom;
    return below < PANEL_HEIGHT && anchor.top > below
        ? { left, width, bottom: window.innerHeight - anchor.top + 4 }
        : { left, width, top: anchor.bottom + 4 };
}

/**
 * Month picker with the field look. Shows "Dezembro de 2026" and opens a
 * Portuguese month grid of its own: the browser's month input showed its
 * picker in the browser's language. Submits `YYYY-MM` under `name`.
 * Uncontrolled with `defaultValue`, controlled with `value`.
 */
export function MonthField({
    label = 'Mês',
    name,
    value,
    defaultValue = '',
    onChange,
    emptyLabel = 'Todos',
    required,
    invalid,
    describedBy,
    className,
}: {
    label?: string;
    name?: string;
    value?: string;
    defaultValue?: string;
    onChange?: (value: string) => void;
    /** Shown when no month is selected. */
    emptyLabel?: string;
    required?: boolean;
    invalid?: boolean;
    describedBy?: string;
    className?: string;
}) {
    const [internal, setInternal] = useState(defaultValue);
    const current = value ?? internal;
    const [open, setOpen] = useState(false);
    const filterChanged = useFilterChange();
    const [year, setYear] = useState(() => Number((isMonth(current) ? current : currentDate()).slice(0, 4)));
    const [placement, setPlacement] = useState<CSSProperties>({});
    const root = useRef<HTMLDivElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const panelId = useId();
    const labelId = useId();
    const valueId = useId();

    useLayoutEffect(() => {
        if (!open) return;
        const place = () => {
            const anchor = trigger.current?.getBoundingClientRect();
            if (anchor) setPlacement(placePanel(anchor));
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);

    function choose(next: string) {
        if (value === undefined) setInternal(next);
        onChange?.(next);
        filterChanged?.();
        setOpen(false);
        trigger.current?.focus();
    }

    const today = currentDate().slice(0, 7);

    return (
        <div
            ref={root}
            data-month-field
            role="group"
            aria-labelledby={labelId}
            className={[styles.field, styles.month, className].filter(Boolean).join(' ')}
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    event.stopPropagation();
                    event.preventDefault();
                    setOpen(false);
                    trigger.current?.focus();
                }
            }}
        >
            <span id={labelId} className={styles.label}>
                {label}
            </span>
            <button
                ref={trigger}
                type="button"
                className={styles.monthControl}
                // "Mês dezembro de 2026": the visible month is part of its name (WCAG 2.5.3).
                aria-labelledby={`${labelId} ${valueId}`}
                aria-haspopup="dialog"
                aria-expanded={open}
                aria-controls={open ? panelId : undefined}
                // aria-invalid is not allowed on a button; the error is announced through aria-describedby.
                data-invalid={invalid || undefined}
                aria-describedby={describedBy}
                onClick={() => {
                    if (!open) setYear(Number((isMonth(current) ? current : today).slice(0, 4)));
                    setOpen(!open);
                }}
            >
                <span id={valueId} className={styles.monthValue}>
                    {isMonth(current) ? formatMonth(current) : emptyLabel}
                </span>
            </button>
            {name !== undefined && <input type="hidden" name={name} value={current} />}
            {open && (
                <div
                    id={panelId}
                    role="dialog"
                    aria-label={`Escolher ${label.toLowerCase()}`}
                    className={styles.monthPanel}
                    style={placement}
                >
                    <div className={styles.monthYear}>
                        <button type="button" aria-label="Ano anterior" onClick={() => setYear(year - 1)}>
                            ‹
                        </button>
                        <strong aria-live="polite">{year}</strong>
                        <button type="button" aria-label="Próximo ano" onClick={() => setYear(year + 1)}>
                            ›
                        </button>
                    </div>
                    <div className={styles.monthGrid}>
                        {MONTHS.map((short, index) => {
                            const month = `${year}-${String(index + 1).padStart(2, '0')}`;
                            return (
                                <button
                                    key={month}
                                    type="button"
                                    aria-label={`${MONTH_NAMES[index]} de ${year}`}
                                    aria-pressed={current === month}
                                    data-today={month === today || undefined}
                                    onClick={() => choose(month)}
                                >
                                    {short}
                                </button>
                            );
                        })}
                    </div>
                    <div className={styles.monthYear}>
                        {required ? (
                            <span />
                        ) : (
                            <button type="button" onClick={() => choose('')}>
                                Limpar
                            </button>
                        )}
                        <button type="button" onClick={() => choose(today)}>
                            Este mês
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
