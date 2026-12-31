import Link from 'next/link';
import { Button } from '@/components/ecds-v1/compat';
import styles from './index.module.css';

type Props = {
    /** Accessible name of the navigation, e.g. "Paginação de despesas". */
    label: string;
    page: number;
    pages: number;
    /** Runs when going to another page (not when opening it in a new tab); then the link leaves the scrolling to it. */
    onLeave?: () => void;
} & (
    | { /** Server-side pages: links to each page's URL. */ href: (page: number) => string; onPageChange?: never }
    | { /** Client-side pages. */ onPageChange: (page: number) => void; href?: never }
);

/** "Anterior · Página 2 de 5 · Próxima". Renders nothing when there is a single page. */
export function Pagination({ label, page, pages, href, onPageChange, onLeave }: Props) {
    if (pages <= 1) return null;

    const step = (target: number, text: string) => {
        const disabled = target < 1 || target > pages;
        if (onPageChange) {
            return (
                <Button
                    type="button"
                    variant="secondary"
                    disabled={disabled}
                    onClick={() => {
                        onLeave?.();
                        onPageChange(target);
                    }}
                >
                    {text}
                </Button>
            );
        }
        return disabled ? (
            <span className={styles.link} aria-disabled="true">
                {text}
            </span>
        ) : (
            <Link className={styles.link} href={href(target)} scroll={!onLeave} onNavigate={onLeave}>
                {text}
            </Link>
        );
    };

    return (
        <nav className={styles.pagination} aria-label={label}>
            {step(page - 1, 'Anterior')}
            <span className={styles.status}>
                Página {page} de {pages}
            </span>
            {step(page + 1, 'Próxima')}
        </nav>
    );
}
