import { formatCurrency } from '@/lib/money';
import styles from './index.module.css';

/** Singular and plural. */
type Noun = readonly [string, string];

/**
 * The last line of a table: the sum of its amount column for every row the
 * filters found, not only those of the page on screen, and it says so.
 */
export function TableTotal({
    totalInCents,
    count,
    noun,
    paged,
    left = 0,
    leftNoun = ['', ''],
}: {
    totalInCents: bigint;
    /** How many rows are in the sum. */
    count: number;
    /** What the rows are: ['despesa', 'despesas']. */
    noun: Noun;
    /** The table has more than one page. */
    paged: boolean;
    /** Rows left out of the sum, and how to say it: ['cancelada não entra', 'canceladas não entram']. */
    left?: number;
    leftNoun?: Noun;
}) {
    if (count + left === 0) return null;
    return (
        <div className={styles.total} role="group" aria-label="Total da tabela">
            <span>
                Total de {count} {noun[count === 1 ? 0 : 1]}
                {paged && ' (todas as páginas)'}
                {left > 0 && (
                    <small>
                        {left} {leftNoun[left === 1 ? 0 : 1]} na soma
                    </small>
                )}
            </span>
            <strong>{formatCurrency(totalInCents)}</strong>
        </div>
    );
}
