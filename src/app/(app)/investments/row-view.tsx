import Link from 'next/link';
import type { LiveRow } from '@/components/live-list';
import styles from './page.module.css';

// Client-safe (no server imports): the page renders its rows with it, and the
// registration form renders a just-created investment from the action's data.

export type InvestmentRowData = {
    id: string;
    name: string;
    product: string | null;
    type: string | null;
    institution: string | null;
    balance: string;
    valuedAt: string;
    share: string;
    status: string;
    archived: boolean;
};

export function investmentRow(i: InvestmentRowData): LiveRow {
    return {
        id: i.id,
        node: (
            <tr key={i.id}>
                <td className={styles.nameCell}>
                    <Link className={styles.investmentLink} href={'/investments/' + i.id}>
                        <strong>{i.name}</strong>
                    </Link>
                    <small className={styles.product}>{i.product}</small>
                </td>
                <td>
                    <span className={styles.badge} data-type={i.type}>
                        {i.type ?? 'Não informado'}
                    </span>
                </td>
                <td>{i.institution ?? '—'}</td>
                <td data-align="end">{i.balance}</td>
                <td>{i.valuedAt}</td>
                <td data-align="end">{i.share}</td>
                <td>
                    <span className={styles.badge} data-status={i.status}>
                        {i.status}
                    </span>
                </td>
                <td>
                    <details className={styles.menu}>
                        <summary aria-label={'Ações de ' + i.name}>⋯</summary>
                        <div>
                            {[
                                ['evolution', 'Ver detalhes'],
                                ['valuations', 'Atualizar saldo'],
                                ['movements', 'Registrar movimentação'],
                                ['edit', 'Editar'],
                                ['archive', i.archived ? 'Restaurar' : 'Arquivar'],
                            ].map(([tab, label]) => (
                                <Link key={tab} href={'/investments/' + i.id + '?tab=' + tab}>
                                    {label}
                                </Link>
                            ))}
                        </div>
                    </details>
                </td>
            </tr>
        ),
    };
}
