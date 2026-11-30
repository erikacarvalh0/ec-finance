import styles from './page-skeleton.module.css';

/** Placeholder shown while a page (or a page section) streams in. */
export function PageSkeleton({ cards = 3 }: { cards?: number }) {
    return (
        <div className={styles.skeleton} role="status" aria-busy="true" aria-live="polite">
            <span className="visually-hidden">Carregando…</span>
            <div className={`${styles.block} ${styles.title}`} />
            {cards > 0 && (
                <div className={styles.cards}>
                    {Array.from({ length: cards }, (_, index) => (
                        <div key={index} className={`${styles.block} ${styles.card}`} />
                    ))}
                </div>
            )}
            <div className={`${styles.block} ${styles.panel}`} />
        </div>
    );
}

/** Single placeholder block for a streamed section. */
export function SectionSkeleton({ height = 240 }: { height?: number }) {
    return (
        <div
            className={`${styles.block}`}
            style={{ height }}
            role="status"
            aria-busy="true"
            aria-label="Carregando seção"
        />
    );
}
