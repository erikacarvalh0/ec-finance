import styles from './index.module.css';

export type StatusBadgeTone = 'paid' | 'pending' | 'imported' | 'exceeded';

const TONES: Record<string, StatusBadgeTone> = {
    Pago: 'paid',
    Paga: 'paid',
    Recebido: 'paid',
    Pendente: 'pending',
};

/**
 * The small pill the tables use for a status ("Pago", "Pendente") or a tag
 * ("Importada"). The tone follows the text unless given.
 */
export function StatusBadge({
    children,
    tone = TONES[children],
    className,
}: {
    children: string;
    tone?: StatusBadgeTone;
    className?: string;
}) {
    return (
        <span className={[styles.badge, tone && styles[tone], className].filter(Boolean).join(' ')}>{children}</span>
    );
}
