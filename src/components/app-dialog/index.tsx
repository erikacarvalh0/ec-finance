'use client';

import { useEffect, useId, useRef, useState, type MouseEvent, type ReactNode, type RefObject } from 'react';
import { Dialog } from '@erikacarvalho/react/Dialog';
import styles from './index.module.css';

const DISCARD_MESSAGE = 'Descartar alterações não salvas?';
const OPTIONS_MAX_HEIGHT = 300;

/**
 * Puts an open ECDS Select list right under its field (or above it when there
 * is more room there), fixed to the viewport. Absolutely positioned, the list
 * made the dialog grow a scrollbar and could end up hidden below the fold.
 */
function placeOptions(list: HTMLElement) {
    const anchor = list.parentElement?.querySelector('.input')?.getBoundingClientRect();
    if (!anchor) return;
    const below = window.innerHeight - anchor.bottom - 8;
    const above = anchor.top - 8;
    const upward = below < Math.min(OPTIONS_MAX_HEIGHT, list.scrollHeight) && above > below;
    Object.assign(list.style, {
        position: 'fixed',
        zIndex: '1000',
        left: `${anchor.left}px`,
        width: `${anchor.width}px`,
        top: upward ? '' : `${anchor.bottom}px`,
        bottom: upward ? `${window.innerHeight - anchor.top}px` : '',
        maxHeight: `${Math.min(OPTIONS_MAX_HEIGHT, upward ? above : below)}px`,
    });
}

/**
 * The ECDS Dialog with the behavior every app dialog needs. Render it only
 * while open (`{open && <AppDialog …/>}`); it calls `onClose` for every way
 * of closing (close button, Esc), and:
 * - labels the dialog by its title and the close button as "Fechar";
 * - keeps Tab inside the dialog and focuses `initialFocus` (or the first field);
 * - returns focus to the element that opened it;
 * - asks before discarding when `isDirty()` is true, and stays open while `busy`.
 */
export function AppDialog({
    title,
    icon,
    headerActions,
    onClose,
    isDirty,
    busy = false,
    initialFocus,
    returnFocusTo,
    size = 'md',
    children,
}: {
    title: string;
    /** An SVG; it is shown in the standard icon tile. */
    icon?: ReactNode;
    headerActions?: ReactNode;
    onClose: () => void;
    isDirty?: () => boolean;
    busy?: boolean;
    /** CSS selector of the element to focus on open. */
    initialFocus?: string;
    /** Where focus goes on close, when the opener is gone (e.g. a menu item). */
    returnFocusTo?: RefObject<HTMLElement | null>;
    size?: 'md' | 'lg';
    children: ReactNode;
}) {
    const container = useRef<HTMLDivElement>(null);
    const titleId = useId();
    // Read during the first render: by the time effects run, the ECDS Dialog
    // (a child, so its effect runs first) has already moved focus inside.
    const [opener] = useState(() =>
        typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null,
    );
    const latest = useRef({ onClose, isDirty, busy, returnFocusTo });
    useEffect(() => {
        latest.current = { onClose, isDirty, busy, returnFocusTo };
    });

    function requestClose() {
        const { onClose, isDirty, busy } = latest.current;
        if (busy) return;
        if (isDirty?.() && !window.confirm(DISCARD_MESSAGE)) return;
        onClose();
    }

    useEffect(() => {
        const dialog = container.current?.querySelector('dialog');
        if (!dialog) return;

        dialog.querySelector('.dialog__title')?.setAttribute('id', titleId);
        dialog.setAttribute('aria-labelledby', titleId);
        dialog.querySelector('.dialog__close')?.setAttribute('aria-label', 'Fechar');

        const focusable = () =>
            Array.from(
                dialog.querySelectorAll<HTMLElement>('button, input, select, textarea, a[href], [tabindex]'),
            ).filter(
                (element) =>
                    element.tabIndex >= 0 &&
                    !element.matches(':disabled, [type="hidden"]') &&
                    (element.checkVisibility?.() ?? true),
            );

        const first = initialFocus
            ? dialog.querySelector<HTMLElement>(initialFocus)
            : focusable().find((element) => !element.classList.contains('dialog__close'));
        first?.focus();

        function handleCancel(event: Event) {
            event.preventDefault();
            // Escape with a Select list open closes only the list (the ECDS Select has no key handling).
            const openList = container.current?.querySelector<HTMLElement>('.option__bg');
            if (openList) {
                openList.click();
                return;
            }
            requestClose();
        }

        function handleTab(event: KeyboardEvent) {
            if (event.key !== 'Tab') return;
            const elements = focusable();
            const firstElement = elements[0];
            const lastElement = elements[elements.length - 1];
            if (!firstElement || !lastElement) return;
            if (event.shiftKey && document.activeElement === firstElement) {
                event.preventDefault();
                lastElement.focus();
            } else if (!event.shiftKey && document.activeElement === lastElement) {
                event.preventDefault();
                firstElement.focus();
            }
        }

        const placeAllOptions = () => dialog.querySelectorAll<HTMLElement>('.option__container').forEach(placeOptions);
        const observer = new MutationObserver(placeAllOptions);
        observer.observe(dialog, { childList: true, subtree: true });

        dialog.addEventListener('cancel', handleCancel);
        dialog.addEventListener('keydown', handleTab);
        dialog.addEventListener('scroll', placeAllOptions, true);
        window.addEventListener('resize', placeAllOptions);
        return () => {
            observer.disconnect();
            dialog.removeEventListener('cancel', handleCancel);
            dialog.removeEventListener('keydown', handleTab);
            dialog.removeEventListener('scroll', placeAllOptions, true);
            window.removeEventListener('resize', placeAllOptions);
            const target = latest.current.returnFocusTo?.current ?? (opener?.isConnected ? opener : null);
            if (target) requestAnimationFrame(() => target.focus());
        };
        // Runs once per opening; the latest callbacks are read through `latest`.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    function handleCloseClick(event: MouseEvent<HTMLDivElement>) {
        if (!(event.target instanceof Element) || !event.target.closest('.dialog__close')) return;
        // Skip the ECDS fade-out so the guard runs before anything closes.
        event.preventDefault();
        event.stopPropagation();
        requestClose();
    }

    return (
        <div
            ref={container}
            className={[styles.root, size === 'lg' && styles.lg].filter(Boolean).join(' ')}
            onClickCapture={handleCloseClick}
        >
            <Dialog
                isOpen
                toggleDialog={requestClose}
                title={title}
                headerActions={headerActions}
                icon={
                    icon ? (
                        <span className={styles.icon} aria-hidden="true">
                            {icon}
                        </span>
                    ) : undefined
                }
            >
                {children}
            </Dialog>
        </div>
    );
}
