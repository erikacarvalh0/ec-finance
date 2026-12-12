'use client';
import {
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    type CSSProperties,
    type ComponentPropsWithoutRef,
    type ChangeEvent,
} from 'react';
import { createPortal } from 'react-dom';
import styles from './index.module.css';

type Props = ComponentPropsWithoutRef<'input'> & { label?: string; customClass?: string };
const iso = (date: Date) =>
    [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join(
        '-',
    );
const display = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split('-').reverse().join('/') : '');
const monthFormat = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });
const CALENDAR_WIDTH = 280;
const CALENDAR_HEIGHT = 330;

/**
 * Where the calendar goes: fixed to the viewport, under the field (or above it
 * when there is no room below), so a dialog or card never clips it or scrolls.
 */
function placeCalendar(anchor: DOMRect): CSSProperties {
    const width = Math.min(CALENDAR_WIDTH, window.innerWidth * 0.85);
    const left = Math.max(8, Math.min(anchor.left, window.innerWidth - width - 8));
    const below = window.innerHeight - anchor.bottom;
    return below < CALENDAR_HEIGHT && anchor.top > below
        ? { position: 'fixed', left, width, bottom: window.innerHeight - anchor.top + 4 }
        : { position: 'fixed', left, width, top: anchor.bottom + 4 };
}
export function DatePicker({
    label,
    customClass,
    name,
    value,
    defaultValue,
    onChange,
    min,
    max,
    required,
    disabled,
    id,
    className,
    type: _type,
    ...props
}: Props) {
    const generatedId = useId();
    const inputId = id || generatedId;
    const [form, setForm] = useState<HTMLFormElement | null>(null);
    const visible = useRef<HTMLInputElement>(null);
    useEffect(() => {
        setForm(visible.current?.form ?? null);
    }, []);
    const initial = String(value ?? defaultValue ?? '');
    const [internal, setInternal] = useState(initial);
    const selected = value === undefined ? internal : String(value);
    const [draft, setDraft] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const [placement, setPlacement] = useState<CSSProperties>({});
    const [month, setMonth] = useState(() => new Date((initial || iso(new Date())) + 'T12:00:00'));
    const root = useRef<HTMLDivElement>(null);
    const field = useRef<HTMLInputElement>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        const form = visible.current?.form;
        const reset = () => {
            setInternal(String(defaultValue ?? ''));
            setDraft(null);
            visible.current?.setCustomValidity('');
            setOpen(false);
        };
        form?.addEventListener('reset', reset);
        return () => form?.removeEventListener('reset', reset);
    }, [defaultValue]);
    useEffect(() => {
        if (!open) return;
        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) setOpen(false);
        };
        document.addEventListener('pointerdown', outside);
        return () => document.removeEventListener('pointerdown', outside);
    }, [open]);
    useLayoutEffect(() => {
        if (!open) return;
        const place = () => {
            const anchor = trigger.current?.parentElement?.getBoundingClientRect();
            if (anchor) setPlacement(placeCalendar(anchor));
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);
        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [open]);
    function choose(next: string, close = true) {
        if (value === undefined) setInternal(next);
        const input = field.current;
        if (input) {
            Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, next);
            input.dispatchEvent(new Event('input', { bubbles: true }));
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
        const eventTarget = input ?? Object.assign(document.createElement('input'), { value: next, name: name ?? '' });
        onChange?.({ target: eventTarget, currentTarget: eventTarget } as ChangeEvent<HTMLInputElement>);
        if (close) {
            root.current?.querySelector<HTMLInputElement>('input[type="text"]')?.setCustomValidity('');
            setDraft(null);
            setOpen(false);
            trigger.current?.focus();
        }
    }
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    const allowed = (day: string) => (!min || day >= String(min)) && (!max || day <= String(max));
    return (
        <div
            ref={root}
            className={[styles.root, label && styles.labelled, required && styles.required, customClass, className]
                .filter(Boolean)
                .join(' ')}
            lang="pt-BR"
            onKeyDown={(event) => {
                if (event.key === 'Escape' && open) {
                    event.stopPropagation();
                    event.preventDefault();
                    setOpen(false);
                    trigger.current?.focus();
                }
            }}
        >
            {label && <label htmlFor={inputId}>{label}</label>}
            {form &&
                createPortal(
                    <input
                        ref={field}
                        type="hidden"
                        name={name}
                        value={selected}
                        disabled={disabled}
                        aria-hidden="true"
                    />,
                    form,
                )}
            <div className={styles.trigger}>
                <input
                    ref={visible}
                    id={inputId}
                    type="text"
                    inputMode="numeric"
                    placeholder="dd/mm/aaaa"
                    value={draft ?? display(selected)}
                    disabled={disabled}
                    required={required}
                    aria-label={props['aria-label'] || label}
                    aria-labelledby={props['aria-labelledby']}
                    aria-describedby={props['aria-describedby']}
                    aria-invalid={props['aria-invalid']}
                    onChange={(event) => {
                        const raw = event.target.value;
                        setDraft(raw);
                        const next = /^\d{4}-\d{2}-\d{2}$/.test(raw)
                            ? raw
                            : /^\d{2}\/\d{2}\/\d{4}$/.test(raw)
                              ? raw.split('/').reverse().join('-')
                              : '';
                        const parsed = new Date(next + 'T12:00:00');
                        const valid =
                            !!next && !Number.isNaN(parsed.getTime()) && iso(parsed) === next && allowed(next);
                        event.target.setCustomValidity(raw && !valid ? 'Informe uma data válida.' : '');
                        choose(valid ? next : '', false);
                    }}
                    onBlur={(event) => {
                        if (!event.target.validationMessage) setDraft(null);
                    }}
                />
                <button
                    ref={trigger}
                    type="button"
                    disabled={disabled}
                    aria-label="Abrir calendário"
                    aria-expanded={open}
                    onClick={() => {
                        if (!open) setMonth(new Date((selected || iso(new Date())) + 'T12:00:00'));
                        setOpen(!open);
                    }}
                >
                    <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                    >
                        <rect x="3" y="5" width="18" height="16" rx="2" />
                        <path d="M7 3v4m10-4v4M3 10h18" />
                    </svg>
                </button>
            </div>
            {open && (
                <div className={styles.calendar} style={placement} role="group" aria-label="Calendário">
                    <div className={styles.header}>
                        <button
                            type="button"
                            aria-label="Mês anterior"
                            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}
                        >
                            ‹
                        </button>
                        <strong aria-live="polite">{monthFormat.format(month)}</strong>
                        <button
                            type="button"
                            aria-label="Próximo mês"
                            onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}
                        >
                            ›
                        </button>
                    </div>
                    <div className={styles.grid}>
                        {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((day) => (
                            <span key={day}>{day}</span>
                        ))}
                        {Array.from({ length: first.getDay() }, (_, i) => (
                            <span key={'blank' + i} />
                        ))}
                        {Array.from({ length: days }, (_, i) => {
                            const day = iso(new Date(month.getFullYear(), month.getMonth(), i + 1));
                            return (
                                <button
                                    key={day}
                                    type="button"
                                    disabled={!allowed(day)}
                                    aria-pressed={selected === day}
                                    aria-label={display(day)}
                                    onClick={() => choose(day)}
                                >
                                    {i + 1}
                                </button>
                            );
                        })}
                    </div>
                    <div className={styles.header}>
                        <button type="button" disabled={required} onClick={() => choose('')}>
                            Limpar
                        </button>
                        <button
                            type="button"
                            disabled={!allowed(iso(new Date()))}
                            onClick={() => choose(iso(new Date()))}
                        >
                            Hoje
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
